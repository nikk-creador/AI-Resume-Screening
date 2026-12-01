from dataclasses import dataclass, field
from enum import StrEnum
import json
import os
from urllib.parse import quote
from urllib.request import Request


class Provider(StrEnum):
    GROQ = "groq"
    OPENAI = "openai"
    GEMINI = "gemini"
    ANTHROPIC = "anthropic"
    XAI = "xai"
    MISTRAL = "mistral"
    OPENROUTER = "openrouter"


@dataclass(frozen=True)
class ProviderDetails:
    label: str
    base_url: str


PROVIDERS = {
    Provider.GROQ: ProviderDetails("Groq", "https://api.groq.com/openai/v1"),
    Provider.OPENAI: ProviderDetails("OpenAI", "https://api.openai.com/v1"),
    Provider.GEMINI: ProviderDetails("Google Gemini", "https://generativelanguage.googleapis.com/v1beta"),
    Provider.ANTHROPIC: ProviderDetails("Anthropic Claude", "https://api.anthropic.com/v1"),
    Provider.XAI: ProviderDetails("xAI Grok", "https://api.x.ai/v1"),
    Provider.MISTRAL: ProviderDetails("Mistral", "https://api.mistral.ai/v1"),
    Provider.OPENROUTER: ProviderDetails("OpenRouter", "https://openrouter.ai/api/v1"),
}


@dataclass(frozen=True)
class ModelConnection:
    base_url: str
    model: str
    api_key: str = field(repr=False)
    provider: Provider | None = None

    def request(self, prompt: str, system_prompt: str, schema_name: str, schema: dict) -> Request:
        max_tokens = int(os.getenv("AI_MAX_TOKENS", "1200"))
        user_message = {"role": "user", "content": prompt}
        messages = [{"role": "system", "content": system_prompt}, user_message]
        headers = {"Content-Type": "application/json", "Authorization": f"Bearer {self.api_key}"}
        schema_format = {"name": schema_name, "strict": True, "schema": schema}

        if self.provider == Provider.GEMINI:
            model = quote(self.model.removeprefix("models/"), safe="")
            path = f"/models/{model}:generateContent"
            headers = {"Content-Type": "application/json", "x-goog-api-key": self.api_key}
            payload = {
                "systemInstruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {
                    "maxOutputTokens": max_tokens,
                    "responseMimeType": "application/json",
                    "responseJsonSchema": schema,
                },
            }
        elif self.provider == Provider.ANTHROPIC:
            path = "/messages"
            headers = {
                "Content-Type": "application/json",
                "x-api-key": self.api_key,
                "anthropic-version": "2023-06-01",
            }
            payload = {
                "model": self.model,
                "system": system_prompt,
                "messages": [user_message],
                "max_tokens": max_tokens,
                "tools": [{
                    "name": "submit_criteria",
                    "description": "Return the suggested screening criteria.",
                    "input_schema": schema,
                }],
                "tool_choice": {"type": "tool", "name": "submit_criteria", "disable_parallel_tool_use": True},
            }
        elif self.provider == Provider.XAI:
            path = "/responses"
            payload = {
                "model": self.model,
                "input": messages,
                "max_output_tokens": max_tokens,
                "store": False,
                "text": {"format": {"type": "json_schema", **schema_format}},
            }
        else:
            path = "/chat/completions"
            payload = {
                "model": self.model,
                "messages": messages,
                "response_format": {"type": "json_schema", "json_schema": schema_format},
            }
            if self.provider == Provider.OPENAI:
                payload["max_completion_tokens"] = max_tokens
            else:
                payload.update(temperature=0, max_tokens=max_tokens)

        return Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )

    def response_text(self, body: dict) -> str | None:
        if self.provider == Provider.GEMINI:
            parts = body["candidates"][0]["content"]["parts"]
            return "".join(part.get("text", "") for part in parts if not part.get("thought"))
        if self.provider == Provider.ANTHROPIC:
            for block in body["content"]:
                if block["type"] == "tool_use" and block["name"] == "submit_criteria":
                    return json.dumps(block["input"])
            return None
        if self.provider == Provider.XAI:
            return "".join(
                block["text"]
                for item in body["output"] if item["type"] == "message"
                for block in item["content"] if block["type"] == "output_text"
            )
        content = body["choices"][0]["message"]["content"]
        if self.provider == Provider.MISTRAL and isinstance(content, list):
            return "".join(chunk["text"] for chunk in content if chunk["type"] == "text")
        return content


def default_model_connection() -> ModelConnection:
    base_url = os.getenv("AI_BASE_URL", "").strip().rstrip("/") or PROVIDERS[Provider.GROQ].base_url
    return ModelConnection(
        base_url=base_url,
        model=os.getenv("AI_MODEL", "").strip() or "openai/gpt-oss-20b",
        api_key=os.getenv("RM_AI_KEY", "").strip() or os.getenv("AI_API_KEY", "").strip(),
        provider=next((provider for provider, details in PROVIDERS.items() if details.base_url == base_url), None),
    )
