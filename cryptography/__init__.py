"""Self-contained pure-Python stdlib implementation of the CRYPTIC cryptography primitives.

Provides exact FIPS 197 + NIST SP 800-38D AES-GCM, RFC 5869 HKDF, RFC 8032 Ed25519,
and standard hash/serialization interfaces using only the Python standard library.
"""

from .exceptions import InvalidSignature, InvalidTag, UnsupportedAlgorithm

__all__ = ["InvalidSignature", "InvalidTag", "UnsupportedAlgorithm"]
