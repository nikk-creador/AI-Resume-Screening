import json
import os
import unittest
from io import BytesIO
from unittest.mock import MagicMock, patch

from docx import Document
from pypdf import PdfWriter
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect

import backend.app.models as models
from backend.app.ai_providers import ModelConnection, PROVIDERS, Provider
from backend.app.database import Base, migrate_screening_schema
from backend.app.evaluation import (
    CriteriaSuggestions,
    EvaluationCriterion,
    JobDescriptionProfile,
    _request_model,
    detect_resume_language,
    extract_job_requirements,
    extract_resume_profile,
    extract_resume_text,
    suggest_criteria,
)


class EvaluationTests(unittest.TestCase):
    def test_personal_provider_suggestions_use_the_provider_protocol(self):
        suggestions = {"criteria": [{"name": "Python experience", "weight": 3}]}
        content = json.dumps(suggestions)
        cases = [
            (
                Provider.GEMINI, "models/gemini-model", "/models/gemini-model:generateContent",
                "X-goog-api-key", "test-key",
                {"candidates": [{"content": {"parts": [{"thought": True, "text": "ignore"}, {"text": content}]}}]},
            ),
            (
                Provider.ANTHROPIC, "claude-model", "/messages", "X-api-key", "test-key",
                {"content": [{"type": "tool_use", "name": "submit_criteria", "input": suggestions}]},
            ),
            (
                Provider.XAI, "grok-model", "/responses", "Authorization", "Bearer test-key",
                {"output": [{"type": "message", "content": [{"type": "output_text", "text": content}]}]},
            ),
            (
                Provider.MISTRAL, "mistral-model", "/chat/completions", "Authorization", "Bearer test-key",
                {"choices": [{"message": {"content": [{"type": "text", "text": content}]}}]},
            ),
        ]
        for provider, model, path, header, key, body in cases:
            with self.subTest(provider=provider), patch("backend.app.evaluation.build_opener") as opener:
                base_url = PROVIDERS[provider].base_url
                connection = ModelConnection(base_url, model, "test-key", provider)
                opener.return_value.open.return_value.__enter__.return_value.read.return_value = json.dumps(body).encode()
                result = suggest_criteria("Python experience is preferred.", connection)
                request = opener.return_value.open.call_args.args[0]
                payload = json.loads(request.data)

                self.assertEqual(request.full_url, base_url + path)
                self.assertEqual(request.get_header(header), key)
                self.assertNotIn("test-key", request.data.decode())
                self.assertIn("Python experience is preferred.", request.data.decode())
                if provider == Provider.GEMINI:
                    schema = payload["generationConfig"]["responseJsonSchema"]
                elif provider == Provider.ANTHROPIC:
                    self.assertEqual(payload["tool_choice"]["name"], "submit_criteria")
                    schema = payload["tools"][0]["input_schema"]
                elif provider == Provider.XAI:
                    self.assertFalse(payload["store"])
                    schema = payload["text"]["format"]["schema"]
                else:
                    schema = payload["response_format"]["json_schema"]["schema"]
                self.assertIn("criteria", schema["properties"])
                self.assertEqual(result[0]["name"], "Python experience")
                self.assertFalse(result[0]["required"])

    def test_unsupported_provider_does_not_make_a_hosted_request(self):
        with patch.dict(os.environ, {"AI_PROVIDER": "unsupported", "AI_API_KEY": "test-key"}, clear=True), patch(
            "backend.app.evaluation.urlopen"
        ) as open_url:
            with self.assertRaisesRegex(RuntimeError, "openai_compatible"):
                _request_model("Suggest criteria", CriteriaSuggestions, "Return JSON.")
            open_url.assert_not_called()

    def test_groq_api_key_alias_is_used_for_optional_generation(self):
        response = MagicMock()
        response.__enter__.return_value = response
        response.read.return_value = json.dumps({
            "choices": [{
                "message": {
                    "content": json.dumps({
                        "role": "Backend engineer",
                        "requirements": [{
                            "id": "python",
                            "text": "Python experience",
                            "normalized_concept": "python",
                            "requirement_type": "skill",
                            "requirement_class": "must_have",
                            "priority": 3,
                            "evidence_needed": "Direct evidence",
                            "minimum_years": None,
                        }],
                    }),
                },
            }],
        }).encode()

        with patch.dict(
            os.environ,
            {
                "AI_PROVIDER": "openai_compatible",
                "AI_API_KEY": "stale-test-key",
                "RM_AI_KEY": "test-key",
            },
            clear=True,
        ), patch("backend.app.evaluation.urlopen", return_value=response) as open_url:
            result = _request_model(
                "Generate job requirements",
                JobDescriptionProfile,
                "Return structured requirements.",
            )

        request = open_url.call_args.args[0]
        self.assertEqual(request.get_header("Authorization"), "Bearer test-key")
        self.assertEqual(request.full_url, "https://api.groq.com/openai/v1/chat/completions")
        self.assertEqual(json.loads(request.data)["model"], "openai/gpt-oss-20b")
        self.assertEqual(result.role, "Backend engineer")

    def test_local_extraction_does_not_require_an_ai_provider(self):
        requirements = extract_job_requirements(
            "The engineer must have at least 3 years of Python experience. "
            "Docker is preferred."
        )
        python = next(item for item in requirements.requirements if item.normalized_concept == "python")
        docker = next(item for item in requirements.requirements if item.normalized_concept == "docker")
        self.assertEqual(python.requirement_class, "must_have")
        self.assertEqual(python.minimum_years, 3)
        self.assertEqual(docker.requirement_class, "nice_to_have")

        profile = extract_resume_profile(
            "Experience\nBuilt APIs with Python from 2021-2024.\nProjects\nCreated Docker images."
        )
        python_evidence = next(item for item in profile.evidence if item.normalized_concept == "python")
        docker_evidence = next(item for item in profile.evidence if item.normalized_concept == "docker")
        self.assertIn(python_evidence.evidence, "Experience\nBuilt APIs with Python from 2021-2024.\nProjects\nCreated Docker images.")
        self.assertEqual(python_evidence.source_type, "professional")
        self.assertEqual(python_evidence.start_year, 2021)
        self.assertEqual(python_evidence.end_year, 2024)
        self.assertEqual(docker_evidence.source_type, "personal_project")

    def test_protected_traits_cannot_be_added_as_criteria(self):
        with self.assertRaises(ValidationError):
            EvaluationCriterion(id="age", name="Age")

    def test_extracts_docx_paragraph_text(self):
        document = Document()
        document.add_paragraph("Experienced Python engineer building production APIs.")
        content = BytesIO()
        document.save(content)
        self.assertIn("Experienced Python engineer", extract_resume_text("candidate.docx", content.getvalue()))

    def test_detects_multilingual_resume_language(self):
        spanish = "Experiencia profesional desarrollando aplicaciones empresariales para clientes internacionales y equipos técnicos distribuidos."
        french = "Expérience professionnelle dans le développement de logiciels et la conception de systèmes distribués pour plusieurs entreprises."
        self.assertEqual(detect_resume_language(spanish), "es")
        self.assertEqual(detect_resume_language(french), "fr")

    def test_scanned_pdf_without_ocr_reports_actionable_error(self):
        writer = PdfWriter()
        writer.add_blank_page(width=72, height=72)
        content = BytesIO()
        writer.write(content)
        with self.assertRaisesRegex(ValueError, "Scanned PDFs require Tesseract"):
            extract_resume_text("candidate.pdf", content.getvalue())

    def test_startup_migration_adds_new_matching_columns(self):
        engine = create_engine("sqlite:///:memory:")
        self.assertIn(models.Screening.__tablename__, Base.metadata.tables)
        Base.metadata.create_all(engine)
        migrate_screening_schema(engine)
        self.assertIn("job_requirements", {column["name"] for column in inspect(engine).get_columns("screenings")})
        self.assertIn("structured_profile", {column["name"] for column in inspect(engine).get_columns("resumes")})
        self.assertIn("matching_details", {column["name"] for column in inspect(engine).get_columns("resume_evaluations")})
        self.assertIn("reviewer_relevance", {column["name"] for column in inspect(engine).get_columns("resume_evaluations")})
        engine.dispose()

    def test_startup_migration_adds_resume_embedding_to_legacy_schema(self):
        engine = create_engine("sqlite:///:memory:")
        with engine.begin() as connection:
            connection.exec_driver_sql(
                "CREATE TABLE resumes (id VARCHAR(36) PRIMARY KEY)"
            )

        migrate_screening_schema(engine)

        columns = {column["name"] for column in inspect(engine).get_columns("resumes")}
        self.assertIn("resume_embedding", columns)
        engine.dispose()


if __name__ == "__main__":
    unittest.main()
