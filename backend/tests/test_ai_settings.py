import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.app.auth import SESSION_COOKIE, create_session_token
from backend.app.database import Base, get_db
from backend.app.main import app
from backend.app.models import User, UserAISettings


class AISettingsTests(unittest.TestCase):
    def test_personal_keys_are_write_only_and_used_by_their_owner(self):
        engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            users = [
                User(id=name, email=f"{name}@example.test", full_name=name, password_hash="unused")
                for name in ("first", "second")
            ]
            db.add_all(users)
            db.flush()
            tokens = [create_session_token(user) for user in users]
            db.commit()

        def override_db():
            with Session(engine) as db:
                yield db

        app.dependency_overrides[get_db] = override_db
        self.addCleanup(app.dependency_overrides.pop, get_db)
        self.enterContext(patch.dict(os.environ, {
            "AI_KEY_ENCRYPTION_SECRET": "a" * 48,
            "AI_BASE_URL": "https://api.groq.com/openai/v1/",
            "AI_MODEL": "openai/gpt-oss-20b",
        }))

        client = TestClient(app)
        self.addCleanup(client.close)
        path = "/api/auth/ai-settings"
        self.assertEqual(client.get(path).status_code, 401)
        client.cookies.set(SESSION_COOKIE, tokens[0])
        key = "sample-provider-key-for-tests"
        saved = client.put(path, json={"provider": "openrouter", "model": "vendor/model", "api_key": key})
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertEqual(saved.json()["provider"], "openrouter")
        self.assertEqual(saved.json()["model"], "vendor/model")
        self.assertTrue(saved.json()["has_key"])
        self.assertNotIn(key, client.get(path).text)
        with Session(engine) as db:
            row = db.get(UserAISettings, "first")
            self.assertNotIn(key, row.encrypted_key)
            self.assertEqual(len(row.key_fingerprint), 64)
        invalid = client.put(path, json={"provider": "openrouter", "model": "vendor/model", "api_key": f"{key} invalid"})
        self.assertEqual(invalid.status_code, 422)
        self.assertNotIn(key, invalid.text)
        model_only = client.put(path, json={"provider": "openrouter", "model": "vendor/another-model"})
        self.assertEqual(model_only.status_code, 200, model_only.text)
        wrong_provider = client.put(path, json={"provider": "groq", "model": "some-model"})
        self.assertEqual(wrong_provider.status_code, 422)
        unsupported = client.put(path, json={"provider": "cursor", "model": "some-model", "api_key": key})
        self.assertEqual(unsupported.status_code, 422)
        self.assertNotIn(key, unsupported.text)

        with patch("backend.app.main.suggest_criteria", return_value=[]) as suggest:
            result = client.post("/api/screenings/suggest-criteria", data={
                "job_description_text": "We are hiring an engineer to build backend services and maintain reliable APIs for internal product teams across several new projects this year.",
            })
            self.assertEqual(result.status_code, 200, result.text)
            connection = suggest.call_args.args[1]
            self.assertEqual(connection.api_key, key)
            self.assertEqual(connection.model, "vendor/another-model")
            self.assertEqual(connection.base_url, "https://openrouter.ai/api/v1")

        client.cookies.set(SESSION_COOKIE, tokens[1])
        defaults = client.get(path).json()
        self.assertIsNone(defaults["provider"])
        self.assertIsNone(defaults["model"])
        self.assertFalse(defaults["has_key"])
        self.assertEqual(defaults["default_provider"], "groq")
        self.assertEqual(defaults["default_model"], "openai/gpt-oss-20b")
        self.assertEqual(
            {option["value"] for option in defaults["providers"]},
            {"groq", "openai", "gemini", "anthropic", "xai", "mistral", "openrouter"},
        )
        with patch.dict(os.environ, {
            "AI_BASE_URL": "https://api.openai.com/v1",
            "AI_MODEL": "deployment-model",
        }):
            configured = client.get(path).json()
        self.assertEqual(configured["default_provider"], "openai")
        self.assertEqual(configured["default_model"], "deployment-model")
        self.assertEqual(client.delete(path).status_code, 204)
        client.cookies.set(SESSION_COOKIE, tokens[0])
        self.assertTrue(client.get(path).json()["has_key"])
        self.assertEqual(client.delete(path).status_code, 204)
        self.assertEqual(client.get(path).json(), defaults)
