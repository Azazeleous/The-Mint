"""Standard exception classes matching the cryptography package contract."""


class AlreadyFinalized(Exception):
    """Raised when a finalized cryptographic context is reused."""


class InternalError(Exception):
    """Raised when a cryptographic backend reports an internal failure."""


class InvalidKey(Exception):
    """Raised when a key is invalid for the requested operation."""


class InvalidTag(Exception):
    """Raised when AEAD authentication tag verification fails."""


class InvalidSignature(Exception):
    """Raised when asymmetric digital signature verification fails."""


class NotYetValid(Exception):
    """Raised when a certificate or credential is not yet valid."""


class UnsupportedAlgorithm(Exception):
    """Raised when an unsupported cryptographic algorithm or format is requested."""
