import base64
import hashlib
import hmac
import os

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field, SecretStr, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from .ai_providers import ModelConnection, PROVIDERS, Provider, default_model_connection
from .auth import get_current_user
from .database import get_db
from .models import User, UserAISettings


class CredentialRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def handle(request: Request):
            try:
                return await handler(request)
            except RequestValidationError as error:
                raise HTTPException(422, "Check the provider, model ID, and API key format.") from error

        return handle


router = APIRouter(prefix="/api/auth/ai-settings", tags=["AI settings"], route_class=CredentialRoute)


class AISettingsInput(BaseModel):
    provider: Provider
    model: str = Field(min_length=1, max_length=160, pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]*$")
    api_key: SecretStr | None = Field(default=None, min_length=1, max_length=1024)

    @field_validator("api_key")
    @classmethod
    def validate_key(cls, value: SecretStr | None) -> SecretStr | None:
        if value and any(not 33 <= ord(char) <= 126 for char in value.get_secret_value()):
            raise ValueError("Use an API key without spaces or control characters.")
        return value


def _storage_keys() -> tuple[Fernet, bytes]:
    secret = os.getenv("AI_KEY_ENCRYPTION_SECRET", "")
    if len(secret) < 32:
        raise RuntimeError("Personal AI key storage is unavailable. Contact the administrator.")
    raw = secret.encode()
    key = hashlib.sha256(b"recruitai/ai-key/encryption/" + raw).digest()
    fingerprint_key = hashlib.sha256(b"recruitai/ai-key/fingerprint/" + raw).digest()
    return Fernet(base64.urlsafe_b64encode(key)), fingerprint_key


def _payload(settings: UserAISettings | None) -> dict:
    default = default_model_connection()
    return {
        "provider": settings.provider if settings else None,
        "model": settings.model if settings else None,
        "has_key": settings is not None,
        "default_provider": default.provider,
        "default_model": default.model,
        "providers": [{"value": provider, "label": details.label} for provider, details in PROVIDERS.items()],
    }


@router.get("")
def read_ai_settings(
    response: Response, db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    response.headers["Cache-Control"] = "no-store"
    return _payload(db.get(UserAISettings, user.id))


@router.put("")
def save_ai_settings(
    data: AISettingsInput, response: Response,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    response.headers["Cache-Control"] = "no-store"
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    settings = db.get(UserAISettings, user.id)
    if data.api_key is None and (settings is None or settings.provider != data.provider):
        raise HTTPException(422, "Enter an API key when choosing a new provider.")
    try:
        cipher, fingerprint_key = _storage_keys()
    except RuntimeError as error:
        raise HTTPException(503, str(error)) from error
    if settings is None:
        settings = UserAISettings(user_id=user.id)
        db.add(settings)
    settings.provider = data.provider
    settings.model = data.model
    if data.api_key is not None:
        raw = data.api_key.get_secret_value().encode()
        settings.encrypted_key = cipher.encrypt(raw).decode()
        settings.key_fingerprint = hmac.new(fingerprint_key, raw, hashlib.sha256).hexdigest()
    db.commit()
    return _payload(settings)


@router.delete("", status_code=204)
def remove_ai_settings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    settings = db.get(UserAISettings, user.id)
    if settings is not None:
        db.delete(settings)
        db.commit()
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


def load_model_connection(db: Session, user_id: str) -> ModelConnection | None:
    settings = db.get(UserAISettings, user_id)
    if settings is None:
        return None
    cipher, _ = _storage_keys()
    try:
        key = cipher.decrypt(settings.encrypted_key.encode()).decode()
    except InvalidToken as error:
        raise RuntimeError("Your saved AI key could not be read. Replace it in AI settings.") from error
    provider = Provider(settings.provider)
    return ModelConnection(PROVIDERS[provider].base_url, settings.model, key, provider)
