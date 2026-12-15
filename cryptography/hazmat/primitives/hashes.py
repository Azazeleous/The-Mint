"""Hash algorithm descriptors backed by Python stdlib hashlib."""
from __future__ import annotations

import hashlib


class HashAlgorithm:
    name: str = ""
    digest_size: int = 0

    def _new_hasher(self):
        return hashlib.new(self.name)

    @property
    def block_size(self) -> int:
        return self._new_hasher().block_size


class MD5(HashAlgorithm):
    name = "md5"
    digest_size = 16


class SHA1(HashAlgorithm):
    name = "sha1"
    digest_size = 20


class SHA224(HashAlgorithm):
    name = "sha224"
    digest_size = 28


class SHA256(HashAlgorithm):
    name = "sha256"
    digest_size = 32


class SHA384(HashAlgorithm):
    name = "sha384"
    digest_size = 48


class SHA512(HashAlgorithm):
    name = "sha512"
    digest_size = 64


class SHA3_224(HashAlgorithm):
    name = "sha3_224"
    digest_size = 28


class SHA3_256(HashAlgorithm):
    name = "sha3_256"
    digest_size = 32


class SHA3_384(HashAlgorithm):
    name = "sha3_384"
    digest_size = 48


class SHA3_512(HashAlgorithm):
    name = "sha3_512"
    digest_size = 64


class Hash:
    """Streaming hash helper compatible with cryptography.hazmat.primitives.hashes.Hash."""

    def __init__(self, algorithm: HashAlgorithm):
        self.algorithm = algorithm
        self._ctx = algorithm._new_hasher()

    def update(self, data: bytes) -> None:
        self._ctx.update(data)

    def finalize(self) -> bytes:
        return self._ctx.digest()
