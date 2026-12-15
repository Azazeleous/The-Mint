"""Self-contained pure-Python stdlib implementation of the CRYPTIC cryptography primitives.

Provides exact FIPS 197 + NIST SP 800-38D AES-GCM, RFC 5869 HKDF, RFC 8032 Ed25519,
and standard hash/serialization interfaces using only the Python standard library.

The local package extends its namespace path so optional upstream cryptography
modules (for example x509 and RSA certificate support) remain importable without
shadowing the local primitives implemented here.
"""

from pkgutil import extend_path

__path__ = extend_path(__path__, __name__)

from .exceptions import (
    AlreadyFinalized,
    AlreadyUpdated,
    InternalError,
    InvalidKey,
    InvalidSignature,
    InvalidTag,
    NotYetFinalized,
    NotYetValid,
    UnsupportedAlgorithm,
)

__all__ = [
    "AlreadyFinalized",
    "AlreadyUpdated",
    "InternalError",
    "InvalidKey",
    "InvalidSignature",
    "InvalidTag",
    "NotYetFinalized",
    "NotYetValid",
    "UnsupportedAlgorithm",
]
