"""Standard exception classes compatible with the upstream cryptography package."""

try:
    from cryptography.hazmat.bindings._rust import exceptions as _rust_exceptions

    _Reasons = _rust_exceptions._Reasons
except Exception:
    class _Reasons:
        """Fallback reason namespace when the optional Rust backend is absent."""

        pass


class AlreadyFinalized(Exception):
    """Raised when a finalized cryptographic context is reused."""


class AlreadyUpdated(Exception):
    """Raised when a finalized or one-shot context is updated again."""


class InternalError(Exception):
    """Raised when a cryptographic backend reports an internal failure."""

    def __init__(self, message, err_code=None):
        super().__init__(message)
        self.err_code = err_code


class InvalidKey(Exception):
    """Raised when a key is invalid for the requested operation."""


class InvalidTag(Exception):
    """Raised when AEAD authentication tag verification fails."""


class InvalidSignature(Exception):
    """Raised when asymmetric digital signature verification fails."""


class NotYetFinalized(Exception):
    """Raised when a result is requested before finalization."""


class NotYetValid(Exception):
    """Raised when a certificate or credential is not yet valid."""


class UnsupportedAlgorithm(Exception):
    """Raised when an unsupported cryptographic algorithm or format is requested."""

    def __init__(self, message, reason=None):
        super().__init__(message)
        self._reason = reason
