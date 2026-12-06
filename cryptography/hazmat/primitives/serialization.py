"""Key serialization enums and DER/PEM helpers matching cryptography.hazmat.primitives.serialization."""
from __future__ import annotations

import base64
from enum import Enum


class Encoding(Enum):
    PEM = "PEM"
    DER = "DER"
    Raw = "Raw"
    OpenSSH = "OpenSSH"


class PublicFormat(Enum):
    SubjectPublicKeyInfo = "SubjectPublicKeyInfo"
    Raw = "Raw"
    OpenSSH = "OpenSSH"


class PrivateFormat(Enum):
    PKCS8 = "PKCS8"
    Raw = "Raw"
    TraditionalOpenSSL = "TraditionalOpenSSL"


class KeySerializationEncryption:
    pass


class NoEncryption(KeySerializationEncryption):
    pass


# RFC 8410 Ed25519 ASN.1 DER prefixes
ED25519_SPKI_PREFIX = bytes.fromhex("302a300506032b6570032100")
ED25519_PKCS8_PREFIX = bytes.fromhex("302e020100300506032b657004220420")


def _wrap_pem(der: bytes, label: str) -> bytes:
    b64 = base64.b64encode(der).decode("ascii")
    lines = [b64[i : i + 64] for i in range(0, len(b64), 64)]
    body = "\n".join(lines)
    return f"-----BEGIN {label}-----\n{body}\n-----END {label}-----\n".encode("ascii")


def _unwrap_pem(pem: bytes, expected_label: str) -> bytes:
    text = pem.decode("ascii").strip()
    begin = f"-----BEGIN {expected_label}-----"
    end = f"-----END {expected_label}-----"
    if not text.startswith(begin) or not text.endswith(end):
        raise ValueError(f"Invalid PEM block for {expected_label}")
    body = text[len(begin) : -len(end)].strip().replace("\r", "").replace("\n", "")
    return base64.b64decode(body)


def load_der_public_key(data: bytes, backend=None):
    from .asymmetric.ed25519 import Ed25519PublicKey

    if len(data) == len(ED25519_SPKI_PREFIX) + 32 and data.startswith(ED25519_SPKI_PREFIX):
        return Ed25519PublicKey.from_public_bytes(data[len(ED25519_SPKI_PREFIX) :])
    raise ValueError("Unsupported DER public key format")


def load_pem_public_key(data: bytes, backend=None):
    return load_der_public_key(_unwrap_pem(data, "PUBLIC KEY"), backend=backend)


def load_der_private_key(data: bytes, password=None, backend=None):
    from .asymmetric.ed25519 import Ed25519PrivateKey

    if password is not None:
        raise ValueError("Encrypted private keys are not supported in stdlib mode")
    if len(data) == len(ED25519_PKCS8_PREFIX) + 32 and data.startswith(ED25519_PKCS8_PREFIX):
        return Ed25519PrivateKey.from_private_bytes(data[len(ED25519_PKCS8_PREFIX) :])
    raise ValueError("Unsupported DER private key format")


def load_pem_private_key(data: bytes, password=None, backend=None):
    return load_der_private_key(_unwrap_pem(data, "PRIVATE KEY"), password=password, backend=backend)
