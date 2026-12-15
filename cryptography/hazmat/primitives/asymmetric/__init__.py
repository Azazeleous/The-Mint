"""Asymmetric primitives namespace with optional upstream extension support."""

from pkgutil import extend_path

__path__ = extend_path(__path__, __name__)

from . import ed25519

__all__ = ["ed25519"]
