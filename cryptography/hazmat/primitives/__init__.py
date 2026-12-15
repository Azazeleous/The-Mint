"""Cryptographic primitives namespace with optional upstream extension support."""

from pkgutil import extend_path

__path__ = extend_path(__path__, __name__)

from . import hashes, serialization

__all__ = ["hashes", "serialization"]
