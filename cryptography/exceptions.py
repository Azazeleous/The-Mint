"""Standard exception classes matching the cryptography package contract."""


class InvalidTag(Exception):
    """Raised when AEAD authentication tag verification fails."""


class InvalidSignature(Exception):
    """Raised when asymmetric digital signature verification fails."""


class UnsupportedAlgorithm(Exception):
    """Raised when an unsupported cryptographic algorithm or format is requested."""
