"""Hash algorithm descriptors backed by Python stdlib hashlib."""
from __future__ import annotations

import hashlib
from abc import ABCMeta


class HashContext(metaclass=ABCMeta):
    """Interface for streaming hash contexts."""


class HashAlgorithm:
    name: str = ""
    digest_size: int = 0

    def _new_hasher(self):
        return hashlib.new(self.name)

    @property
    def block_size(self) -> int:
        return self._new_hasher().block_size


class ExtendableOutputFunction:
    """Marker interface for extendable-output hash algorithms."""


class SHAKE128(HashAlgorithm, ExtendableOutputFunction):
    name = "shake128"
    block_size = None

    def __init__(self, digest_size: int):
        if not isinstance(digest_size, int) or digest_size < 1:
            raise ValueError("digest_size must be a positive integer")
        self.digest_size = digest_size

    def _new_hasher(self):
        return hashlib.shake_128()


class SHAKE256(HashAlgorithm, ExtendableOutputFunction):
    name = "shake256"
    block_size = None

    def __init__(self, digest_size: int):
        if not isinstance(digest_size, int) or digest_size < 1:
            raise ValueError("digest_size must be a positive integer")
        self.digest_size = digest_size

    def _new_hasher(self):
        return hashlib.shake_256()


class BLAKE2b(HashAlgorithm):
    name = "blake2b"
    digest_size = 64
    block_size = 128


class BLAKE2s(HashAlgorithm):
    name = "blake2s"
    digest_size = 32
    block_size = 64


class SHA512_224(HashAlgorithm):
    name = "sha512_224"
    digest_size = 28
    block_size = 128


class SHA512_256(HashAlgorithm):
    name = "sha512_256"
    digest_size = 32
    block_size = 128


class SM3(HashAlgorithm):
    name = "sm3"
    digest_size = 32
    block_size = 64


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


class Hash(HashContext):
    """Streaming hash helper compatible with cryptography.hazmat.primitives.hashes.Hash."""

    def __init__(self, algorithm: HashAlgorithm):
        self.algorithm = algorithm
        self._ctx = algorithm._new_hasher()

    def update(self, data: bytes) -> None:
        self._ctx.update(data)

    def finalize(self, length: int | None = None) -> bytes:
        if isinstance(self.algorithm, ExtendableOutputFunction):
            return self._ctx.digest(length or self.algorithm.digest_size)
        return self._ctx.digest()
