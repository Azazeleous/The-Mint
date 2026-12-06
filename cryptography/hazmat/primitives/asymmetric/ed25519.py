"""Exact RFC 8032 Ed25519 implementation in pure Python stdlib."""
from __future__ import annotations

import hashlib
import os

from ....exceptions import InvalidSignature
from ..serialization import (
    ED25519_PKCS8_PREFIX,
    ED25519_SPKI_PREFIX,
    Encoding,
    NoEncryption,
    PrivateFormat,
    PublicFormat,
    _wrap_pem,
)

# Curve25519 Edwards parameters (RFC 8032 Section 5.1)
_P = (1 << 255) - 19
_L = (1 << 252) + 27742317777372353535851937790883648493
_D = (-121665 * pow(121666, _P - 2, _P)) % _P
_I = pow(2, (_P - 1) // 4, _P)  # sqrt(-1) mod p


def _xrecover(y: int) -> int:
    xx = (y * y - 1) * pow(_D * y * y + 1, _P - 2, _P) % _P
    x = pow(xx, (_P + 3) // 8, _P)
    if (x * x - xx) % _P != 0:
        x = (x * _I) % _P
    if x % 2 != 0:
        x = _P - x
    return x


_BY = (4 * pow(5, _P - 2, _P)) % _P
_BX = _xrecover(_BY)
_B = (_BX, _BY, 1, (_BX * _BY) % _P)
_NEUTRAL = (0, 1, 1, 0)


def _point_add(p1: tuple[int, int, int, int], p2: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    x1, y1, z1, t1 = p1
    x2, y2, z2, t2 = p2
    a = ((y1 - x1) * (y2 - x2)) % _P
    b = ((y1 + x1) * (y2 + x2)) % _P
    c = (2 * _D * t1 * t2) % _P
    d = (2 * z1 * z2) % _P
    e = (b - a) % _P
    f = (d - c) % _P
    g = (d + c) % _P
    h = (b + a) % _P
    return ((e * f) % _P, (g * h) % _P, (f * g) % _P, (e * h) % _P)


def _point_double(p1: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    x1, y1, z1, _ = p1
    a = (x1 * x1) % _P
    b = (y1 * y1) % _P
    c = (2 * z1 * z1) % _P
    h = (a + b) % _P
    e = (h - ((x1 + y1) * (x1 + y1))) % _P
    g = (a - b) % _P
    f = (c + g) % _P
    return ((e * f) % _P, (g * h) % _P, (f * g) % _P, (e * h) % _P)


def _scalar_mult(s: int, point: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    result = _NEUTRAL
    addend = point
    k = s
    while k > 0:
        if k & 1:
            result = _point_add(result, addend)
        addend = _point_double(addend)
        k >>= 1
    return result


def _point_equal(p1: tuple[int, int, int, int], p2: tuple[int, int, int, int]) -> bool:
    x1, y1, z1, _ = p1
    x2, y2, z2, _ = p2
    return ((x1 * z2 - x2 * z1) % _P == 0) and ((y1 * z2 - y2 * z1) % _P == 0)


def _encode_point(point: tuple[int, int, int, int]) -> bytes:
    x, y, z, _ = point
    zinv = pow(z, _P - 2, _P)
    ax = (x * zinv) % _P
    ay = (y * zinv) % _P
    encoded = ay | ((ax & 1) << 255)
    return encoded.to_bytes(32, "little")


def _decode_point(raw: bytes) -> tuple[int, int, int, int]:
    if len(raw) != 32:
        raise ValueError("Ed25519 encoded point must be 32 bytes")
    val = int.from_bytes(raw, "little")
    y = val & ((1 << 255) - 1)
    sign = (val >> 255) & 1
    if y >= _P:
        raise ValueError("Non-canonical y coordinate")
    u = (y * y - 1) % _P
    v = (_D * y * y + 1) % _P
    v_inv = pow(v, _P - 2, _P)
    xx = (u * v_inv) % _P
    x = pow(xx, (_P + 3) // 8, _P)
    if (x * x - xx) % _P != 0:
        x = (x * _I) % _P
    if (x * x - xx) % _P != 0:
        raise ValueError("Point not on Ed25519 curve")
    if x == 0 and sign == 1:
        raise ValueError("Invalid negative zero x coordinate")
    if (x & 1) != sign:
        x = _P - x
    return (x, y, 1, (x * y) % _P)


def _clamp_scalar(h32: bytes) -> int:
    arr = bytearray(h32)
    arr[0] &= 248
    arr[31] &= 127
    arr[31] |= 64
    return int.from_bytes(arr, "little")


class Ed25519PublicKey:
    """RFC 8032 Ed25519 public verification key."""

    def __init__(self, raw_bytes: bytes):
        if not isinstance(raw_bytes, (bytes, bytearray, memoryview)):
            raise TypeError("public key bytes required")
        b = bytes(raw_bytes)
        if len(b) != 32:
            raise ValueError("An Ed25519 public key is 32 bytes long")
        self._raw = b
        self._point = _decode_point(b)

    @classmethod
    def from_public_bytes(cls, data: bytes) -> "Ed25519PublicKey":
        return cls(data)

    def public_bytes(self, encoding: Encoding, format: PublicFormat) -> bytes:
        if encoding == Encoding.Raw and format == PublicFormat.Raw:
            return self._raw
        if encoding == Encoding.DER and format == PublicFormat.SubjectPublicKeyInfo:
            return ED25519_SPKI_PREFIX + self._raw
        if encoding == Encoding.PEM and format == PublicFormat.SubjectPublicKeyInfo:
            return _wrap_pem(ED25519_SPKI_PREFIX + self._raw, "PUBLIC KEY")
        raise ValueError("Unsupported Ed25519 public key encoding/format")

    def verify(self, signature: bytes, data: bytes) -> None:
        if not isinstance(signature, (bytes, bytearray, memoryview)):
            raise InvalidSignature("Signature must be bytes")
        if not isinstance(data, (bytes, bytearray, memoryview)):
            raise TypeError("Message data must be bytes")
        sig = bytes(signature)
        msg = bytes(data)
        if len(sig) != 64:
            raise InvalidSignature("Ed25519 signature must be 64 bytes")
        r_bytes = sig[:32]
        s = int.from_bytes(sig[32:], "little")
        if s >= _L:
            raise InvalidSignature("Ed25519 signature scalar S out of range")
        try:
            r_point = _decode_point(r_bytes)
        except ValueError as exc:
            raise InvalidSignature("Invalid R point in Ed25519 signature") from exc

        k = int.from_bytes(hashlib.sha512(r_bytes + self._raw + msg).digest(), "little") % _L
        lhs = _scalar_mult((8 * s) % _L, _B)
        rhs = _point_add(_scalar_mult(8, r_point), _scalar_mult((8 * k) % _L, self._point))
        if not _point_equal(lhs, rhs):
            raise InvalidSignature("Ed25519 signature verification failed")

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Ed25519PublicKey) and self._raw == other._raw


class Ed25519PrivateKey:
    """RFC 8032 Ed25519 private signing key."""

    def __init__(self, seed: bytes):
        if not isinstance(seed, (bytes, bytearray, memoryview)):
            raise TypeError("private key seed bytes required")
        b = bytes(seed)
        if len(b) != 32:
            raise ValueError("An Ed25519 private key is 32 bytes long")
        self._seed = b
        h = hashlib.sha512(b).digest()
        self._scalar = _clamp_scalar(h[:32])
        self._prefix = h[32:]
        self._pub_raw = _encode_point(_scalar_mult(self._scalar, _B))

    @classmethod
    def generate(cls) -> "Ed25519PrivateKey":
        return cls(os.urandom(32))

    @classmethod
    def from_private_bytes(cls, data: bytes) -> "Ed25519PrivateKey":
        return cls(data)

    def public_key(self) -> Ed25519PublicKey:
        return Ed25519PublicKey(self._pub_raw)

    def private_bytes(
        self,
        encoding: Encoding,
        format: PrivateFormat,
        encryption_algorithm,
    ) -> bytes:
        if not isinstance(encryption_algorithm, NoEncryption):
            raise ValueError("Only NoEncryption is supported in stdlib mode")
        if encoding == Encoding.Raw and format == PrivateFormat.Raw:
            return self._seed
        if encoding == Encoding.DER and format == PrivateFormat.PKCS8:
            return ED25519_PKCS8_PREFIX + self._seed
        if encoding == Encoding.PEM and format == PrivateFormat.PKCS8:
            return _wrap_pem(ED25519_PKCS8_PREFIX + self._seed, "PRIVATE KEY")
        raise ValueError("Unsupported Ed25519 private key encoding/format")

    def sign(self, data: bytes) -> bytes:
        if not isinstance(data, (bytes, bytearray, memoryview)):
            raise TypeError("Message data must be bytes")
        msg = bytes(data)
        r = int.from_bytes(hashlib.sha512(self._prefix + msg).digest(), "little") % _L
        r_bytes = _encode_point(_scalar_mult(r, _B))
        k = int.from_bytes(hashlib.sha512(r_bytes + self._pub_raw + msg).digest(), "little") % _L
        s = (r + k * self._scalar) % _L
        return r_bytes + s.to_bytes(32, "little")
