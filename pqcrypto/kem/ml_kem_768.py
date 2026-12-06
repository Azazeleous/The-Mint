"""Pure-Python NIST FIPS 203 ML-KEM-768 (Key Encapsulation Mechanism).

Implements FIPS 203 Final (August 2024) parameters for ML-KEM-768:
  n = 256, q = 3329, k = 3, eta1 = 2, eta2 = 2, du = 10, dv = 4
  PUBLIC_KEY_SIZE = 1184, SECRET_KEY_SIZE = 2400,
  CIPHERTEXT_SIZE = 1088, SHARED_SECRET_SIZE = 32
"""
from __future__ import annotations

import hashlib
import hmac
import os

_N = 256
_Q = 3329
_K = 3
_ETA1 = 2
_ETA2 = 2
_DU = 10
_DV = 4

PUBLIC_KEY_SIZE = 1184
SECRET_KEY_SIZE = 2400
CIPHERTEXT_SIZE = 1088
SHARED_SECRET_SIZE = 32


def _bit_rev7(x: int) -> int:
    r = 0
    for _ in range(7):
        r = (r << 1) | (x & 1)
        x >>= 1
    return r


_ZETAS = tuple(pow(17, _bit_rev7(i), _Q) for i in range(128))
_BASEMUL_ZETAS = tuple(pow(17, 2 * _bit_rev7(i) + 1, _Q) for i in range(128))
_INV_128 = pow(128, _Q - 2, _Q)  # 3303


def _g_hash(data: bytes) -> tuple[bytes, bytes]:
    digest = hashlib.sha3_512(data).digest()
    return digest[:32], digest[32:]


def _h_hash(data: bytes) -> bytes:
    return hashlib.sha3_256(data).digest()


def _j_hash(data: bytes) -> bytes:
    return hashlib.shake_256(data).digest(32)


def _prf(eta: int, seed: bytes, nonce: int) -> bytes:
    return hashlib.shake_256(seed + bytes((nonce,))).digest(64 * eta)


def _ntt(poly: list[int]) -> list[int]:
    f = poly[:]
    q = _Q
    zetas = _ZETAS
    i = 1
    length = 128
    while length >= 2:
        for start in range(0, 256, 2 * length):
            zeta = zetas[i]
            i += 1
            for j in range(start, start + length):
                t = (zeta * f[j + length]) % q
                f[j + length] = (f[j] - t) % q
                f[j] = (f[j] + t) % q
        length >>= 1
    return f


def _inv_ntt(poly: list[int]) -> list[int]:
    f = poly[:]
    q = _Q
    zetas = _ZETAS
    i = 127
    length = 2
    while length <= 128:
        for start in range(0, 256, 2 * length):
            zeta = zetas[i]
            i -= 1
            for j in range(start, start + length):
                t = f[j]
                f[j] = (t + f[j + length]) % q
                f[j + length] = (zeta * (f[j + length] - t)) % q
        length <<= 1
    inv128 = _INV_128
    return [(c * inv128) % q for c in f]


def _multiply_ntts(f: list[int], g: list[int]) -> list[int]:
    q = _Q
    z = _BASEMUL_ZETAS
    h = [0] * 256
    for i in range(128):
        a0 = f[2 * i]
        a1 = f[2 * i + 1]
        b0 = g[2 * i]
        b1 = g[2 * i + 1]
        h[2 * i] = (a0 * b0 + a1 * b1 * z[i]) % q
        h[2 * i + 1] = (a0 * b1 + a1 * b0) % q
    return h


def _poly_add(a: list[int], b: list[int]) -> list[int]:
    q = _Q
    return [(x + y) % q for x, y in zip(a, b)]


def _poly_sub(a: list[int], b: list[int]) -> list[int]:
    q = _Q
    return [(x - y) % q for x, y in zip(a, b)]


def _sample_ntt(rho: bytes, j_byte: int, i_byte: int) -> list[int]:
    # FIPS 203 Algorithm 7: SampleNTT(B) where B = rho || j || i
    xof = hashlib.shake_128(rho + bytes((j_byte, i_byte)))
    stream_len = 840
    while True:
        buf = xof.digest(stream_len)
        a: list[int] = []
        pos = 0
        q = _Q
        while len(a) < 256 and pos + 3 <= len(buf):
            b0 = buf[pos]
            b1 = buf[pos + 1]
            b2 = buf[pos + 2]
            pos += 3
            d1 = b0 | ((b1 & 0x0F) << 8)
            d2 = (b1 >> 4) | (b2 << 4)
            if d1 < q:
                a.append(d1)
            if d2 < q and len(a) < 256:
                a.append(d2)
        if len(a) == 256:
            return a
        stream_len += 336


def _sample_poly_cbd(eta: int, buf: bytes) -> list[int]:
    # FIPS 203 Algorithm 8: SamplePolyCBD_eta(B)
    bits_int = int.from_bytes(buf, "little")
    mask = (1 << eta) - 1
    q = _Q
    f = [0] * 256
    for i in range(256):
        x = (bits_int & mask).bit_count()
        bits_int >>= eta
        y = (bits_int & mask).bit_count()
        bits_int >>= eta
        f[i] = (x - y) % q
    return f


def _compress(x: int, d: int) -> int:
    # Exact integer equivalent of round((2^d / q) * x) mod 2^d
    return (((x << d) + (_Q // 2)) // _Q) & ((1 << d) - 1)


def _decompress(y: int, d: int) -> int:
    # Exact integer equivalent of round((q / 2^d) * y)
    return (y * _Q + (1 << (d - 1))) >> d


def _byte_encode(coeffs: list[int], d: int) -> bytes:
    # FIPS 203 Algorithm 5: ByteEncode_d(F)
    acc = 0
    shift = 0
    mask = (1 << d) - 1
    for c in coeffs:
        acc |= (c & mask) << shift
        shift += d
    return acc.to_bytes(32 * d, "little")


def _byte_decode(data: bytes, d: int) -> list[int]:
    # FIPS 203 Algorithm 6: ByteDecode_d(B)
    acc = int.from_bytes(data, "little")
    mask = (1 << d) - 1
    m = _Q if d == 12 else (1 << d)
    out = [0] * 256
    for i in range(256):
        out[i] = (acc & mask) % m
        acc >>= d
    return out


def _kpke_keygen(seed_d: bytes) -> tuple[bytes, bytes]:
    rho, sigma = _g_hash(seed_d + bytes((_K,)))
    a_hat = [[_sample_ntt(rho, j, i) for j in range(_K)] for i in range(_K)]
    n_ctr = 0
    s: list[list[int]] = []
    for _ in range(_K):
        s.append(_sample_poly_cbd(_ETA1, _prf(_ETA1, sigma, n_ctr)))
        n_ctr += 1
    e: list[list[int]] = []
    for _ in range(_K):
        e.append(_sample_poly_cbd(_ETA1, _prf(_ETA1, sigma, n_ctr)))
        n_ctr += 1

    s_hat = [_ntt(p) for p in s]
    e_hat = [_ntt(p) for p in e]

    t_hat: list[list[int]] = []
    for i in range(_K):
        acc = e_hat[i]
        for j in range(_K):
            acc = _poly_add(acc, _multiply_ntts(a_hat[i][j], s_hat[j]))
        t_hat.append(acc)

    ek_pke = b"".join(_byte_encode(p, 12) for p in t_hat) + rho
    dk_pke = b"".join(_byte_encode(p, 12) for p in s_hat)
    return ek_pke, dk_pke


def _kpke_encrypt(ek_pke: bytes, msg: bytes, coins: bytes) -> bytes:
    t_hat = [_byte_decode(ek_pke[384 * i : 384 * (i + 1)], 12) for i in range(_K)]
    rho = ek_pke[384 * _K : 384 * _K + 32]
    a_hat = [[_sample_ntt(rho, j, i) for j in range(_K)] for i in range(_K)]

    n_ctr = 0
    r: list[list[int]] = []
    for _ in range(_K):
        r.append(_sample_poly_cbd(_ETA1, _prf(_ETA1, coins, n_ctr)))
        n_ctr += 1
    e1: list[list[int]] = []
    for _ in range(_K):
        e1.append(_sample_poly_cbd(_ETA2, _prf(_ETA2, coins, n_ctr)))
        n_ctr += 1
    e2 = _sample_poly_cbd(_ETA2, _prf(_ETA2, coins, n_ctr))

    r_hat = [_ntt(p) for p in r]

    # u = NTT^-1(A^T * r_hat) + e1
    u: list[list[int]] = []
    for i in range(_K):
        acc = [0] * 256
        for j in range(_K):
            acc = _poly_add(acc, _multiply_ntts(a_hat[j][i], r_hat[j]))
        u.append(_poly_add(_inv_ntt(acc), e1[i]))

    # v = NTT^-1(t_hat^T * r_hat) + e2 + Decompress_1(ByteDecode_1(m))
    mu = [_decompress(b, 1) for b in _byte_decode(msg, 1)]
    v_acc = [0] * 256
    for i in range(_K):
        v_acc = _poly_add(v_acc, _multiply_ntts(t_hat[i], r_hat[i]))
    v = _poly_add(_poly_add(_inv_ntt(v_acc), e2), mu)

    c1 = b"".join(_byte_encode([_compress(c, _DU) for c in poly], _DU) for poly in u)
    c2 = _byte_encode([_compress(c, _DV) for c in v], _DV)
    return c1 + c2


def _kpke_decrypt(dk_pke: bytes, ciphertext: bytes) -> bytes:
    c1_len = 32 * _DU * _K
    c1 = ciphertext[:c1_len]
    c2 = ciphertext[c1_len:]

    u: list[list[int]] = []
    stride = 32 * _DU
    for i in range(_K):
        u.append([_decompress(c, _DU) for c in _byte_decode(c1[i * stride : (i + 1) * stride], _DU)])
    v = [_decompress(c, _DV) for c in _byte_decode(c2, _DV)]
    s_hat = [_byte_decode(dk_pke[384 * i : 384 * (i + 1)], 12) for i in range(_K)]

    acc = [0] * 256
    for i in range(_K):
        acc = _poly_add(acc, _multiply_ntts(s_hat[i], _ntt(u[i])))
    w = _poly_sub(v, _inv_ntt(acc))
    return _byte_encode([_compress(c, 1) for c in w], 1)


def keygen_internal(d: bytes, z: bytes) -> tuple[bytes, bytes]:
    if len(d) != 32 or len(z) != 32:
        raise ValueError("ML-KEM-768 internal seeds d and z must be 32 bytes each")
    ek, dk_pke = _kpke_keygen(d)
    dk = dk_pke + ek + _h_hash(ek) + z
    return ek, dk


def keygen() -> tuple[bytes, bytes]:
    """Generate an ML-KEM-768 (public_key, secret_key) pair."""
    return keygen_internal(os.urandom(32), os.urandom(32))


def encaps_internal(public_key: bytes, m: bytes) -> tuple[bytes, bytes]:
    if not isinstance(public_key, (bytes, bytearray, memoryview)):
        raise TypeError("public_key must be bytes")
    ek = bytes(public_key)
    if len(ek) != PUBLIC_KEY_SIZE:
        raise ValueError("Invalid ML-KEM-768 public key size")
    # FIPS 203 Section 7.2 encapsulation key modulus check
    for i in range(_K):
        chunk = ek[384 * i : 384 * (i + 1)]
        if _byte_encode(_byte_decode(chunk, 12), 12) != chunk:
            raise ValueError("ML-KEM-768 public key failed modulus check")
    shared_secret, coins = _g_hash(m + _h_hash(ek))
    ciphertext = _kpke_encrypt(ek, m, coins)
    return ciphertext, shared_secret


def encaps(public_key: bytes) -> tuple[bytes, bytes]:
    """Encapsulate a 32-byte shared secret to an ML-KEM-768 public key."""
    return encaps_internal(public_key, os.urandom(32))


def decaps(secret_key: bytes, ciphertext: bytes) -> bytes:
    """Decapsulate a 32-byte shared secret using an ML-KEM-768 secret key."""
    if not isinstance(secret_key, (bytes, bytearray, memoryview)):
        raise TypeError("secret_key must be bytes")
    if not isinstance(ciphertext, (bytes, bytearray, memoryview)):
        raise TypeError("ciphertext must be bytes")
    dk = bytes(secret_key)
    c = bytes(ciphertext)
    if len(dk) != SECRET_KEY_SIZE:
        raise ValueError("Invalid ML-KEM-768 secret key size")
    if len(c) != CIPHERTEXT_SIZE:
        raise ValueError("Invalid ML-KEM-768 ciphertext size")

    dk_pke = dk[: 384 * _K]
    ek_pke = dk[384 * _K : 768 * _K + 32]
    h = dk[768 * _K + 32 : 768 * _K + 64]
    z = dk[768 * _K + 64 : 768 * _K + 96]

    m_prime = _kpke_decrypt(dk_pke, c)
    k_prime, r_prime = _g_hash(m_prime + h)
    k_bar = _j_hash(z + c)
    c_prime = _kpke_encrypt(ek_pke, m_prime, r_prime)
    return k_prime if hmac.compare_digest(c, c_prime) else k_bar
