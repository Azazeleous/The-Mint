"""Exact RFC 5869 HKDF implementation using Python stdlib hmac and hashlib."""
from __future__ import annotations

import hmac
from typing import Optional

from ..hashes import HashAlgorithm


class HKDF:
    """HMAC-based Extract-and-Expand Key Derivation Function (RFC 5869)."""

    def __init__(
        self,
        algorithm: HashAlgorithm,
        length: int,
        salt: Optional[bytes],
        info: Optional[bytes],
        backend=None,
    ):
        if not isinstance(algorithm, HashAlgorithm):
            raise TypeError("algorithm must be a HashAlgorithm instance")
        if length <= 0 or length > 255 * algorithm.digest_size:
            raise ValueError("HKDF output length out of RFC 5869 bounds")
        self._algorithm = algorithm
        self._length = length
        self._salt = salt if salt is not None else (b"\x00" * algorithm.digest_size)
        self._info = info if info is not None else b""
        self._used = False

    def derive(self, key_material: bytes) -> bytes:
        if self._used:
            raise ValueError("HKDF instances can only be used once")
        if not isinstance(key_material, (bytes, bytearray, memoryview)):
            raise TypeError("key_material must be bytes-like")
        self._used = True

        hash_name = self._algorithm.name
        hash_len = self._algorithm.digest_size

        # Step 1: HKDF-Extract(salt, IKM) -> PRK
        prk = hmac.new(self._salt, bytes(key_material), hash_name).digest()

        # Step 2: HKDF-Expand(PRK, info, L) -> OKM
        n_blocks = (self._length + hash_len - 1) // hash_len
        okm = bytearray()
        t_prev = b""
        for counter in range(1, n_blocks + 1):
            t_prev = hmac.new(prk, t_prev + self._info + bytes([counter]), hash_name).digest()
            okm.extend(t_prev)
        return bytes(okm[: self._length])

    def verify(self, key_material: bytes, expected_key: bytes) -> None:
        from ....exceptions import InvalidSignature

        derived = self.derive(key_material)
        if not hmac.compare_digest(derived, expected_key):
            raise InvalidSignature("HKDF key verification failed")
