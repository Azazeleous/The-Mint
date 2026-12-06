"""Self-contained pure-Python NIST FIPS 203 (ML-KEM-768) & FIPS 204 (ML-DSA-65) provider.

Zero external dependencies: relies solely on Python 3.11+ stdlib hashlib (SHA3/SHAKE),
hmac, and os.urandom.
"""


class InvalidSignatureError(Exception):
    """Raised when post-quantum digital signature verification fails."""


__all__ = ["InvalidSignatureError"]
