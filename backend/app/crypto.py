"""Encryption for sensor auth secrets at rest.

No upstream data source. Fernet (AES-128-CBC + HMAC) with the key from
SENSOR_SECRET_KEY in the environment; nothing secret is ever stored in
plaintext or returned by the API.
"""

from __future__ import annotations

import json
from typing import Any

from cryptography.fernet import Fernet, InvalidToken


class SecretsUnavailable(Exception):
    """SENSOR_SECRET_KEY is missing/invalid but an operation needs it."""


def _fernet(key: str) -> Fernet:
    if not key:
        raise SecretsUnavailable(
            "SENSOR_SECRET_KEY is not configured; generate one with the "
            "cryptography Fernet.generate_key() one-liner in .env.example"
        )
    try:
        return Fernet(key.encode())
    except (ValueError, TypeError) as exc:
        raise SecretsUnavailable("SENSOR_SECRET_KEY is not a valid Fernet key") from exc


def encrypt_json(value: dict[str, Any], key: str) -> str:
    return _fernet(key).encrypt(json.dumps(value).encode()).decode()


def decrypt_json(token: str, key: str) -> dict[str, Any]:
    try:
        raw = _fernet(key).decrypt(token.encode())
    except InvalidToken as exc:
        raise SecretsUnavailable("stored secret cannot be decrypted with this key") from exc
    result: dict[str, Any] = json.loads(raw)
    return result
