"""Pure-Python NIST FIPS 204 ML-DSA-65 (Digital Signature Algorithm).

Implements FIPS 204 Final (August 2024) parameters for ML-DSA-65:
  n = 256, q = 8380417, d = 13, k = 6, l = 5, eta = 4, tau = 49, beta = 196,
  gamma1 = 2^19, gamma2 = (q-1)/32 = 261888, omega = 55, lambda = 192
  PUBLIC_KEY_SIZE = 1952, SECRET_KEY_SIZE = 4032, SIGNATURE_SIZE = 3309
"""
from __future__ import annotations

import hashlib
import hmac
import os

from .. import InvalidSignatureError

_N = 256
_Q = 8380417
_D = 13
_K = 6
_L = 5
_ETA = 4
_TAU = 49
_BETA = 196
_GAMMA1 = 1 << 19  # 524288
_GAMMA2 = (_Q - 1) // 32  # 261888
_OMEGA = 55
_C_TILDE_BYTES = 48  # lambda // 4 = 192 // 4

PUBLIC_KEY_SIZE = 1952
SECRET_KEY_SIZE = 4032
SIGNATURE_SIZE = 3309


def _bit_rev8(x: int) -> int:
    r = 0
    for _ in range(8):
        r = (r << 1) | (x & 1)
        x >>= 1
    return r


_ZETAS = tuple(pow(1753, _bit_rev8(i), _Q) for i in range(256))
_INV_256 = pow(256, _Q - 2, _Q)  # 8347681


def _ntt(poly: list[int]) -> list[int]:
    w = [c % _Q for c in poly]
    q = _Q
    zetas = _ZETAS
    m = 0
    length = 128
    while length >= 1:
        for start in range(0, 256, 2 * length):
            m += 1
            zeta = zetas[m]
            for j in range(start, start + length):
                t = (zeta * w[j + length]) % q
                w[j + length] = (w[j] - t) % q
                w[j] = (w[j] + t) % q
        length >>= 1
    return w


def _inv_ntt(poly: list[int]) -> list[int]:
    w = poly[:]
    q = _Q
    zetas = _ZETAS
    m = 256
    length = 1
    while length < 256:
        for start in range(0, 256, 2 * length):
            m -= 1
            zeta = (-zetas[m]) % q
            for j in range(start, start + length):
                t = w[j]
                w[j] = (t + w[j + length]) % q
                w[j + length] = (zeta * (t - w[j + length])) % q
        length <<= 1
    inv256 = _INV_256
    return [(c * inv256) % q for c in w]


def _poly_add(a: list[int], b: list[int]) -> list[int]:
    q = _Q
    return [(x + y) % q for x, y in zip(a, b)]


def _poly_sub(a: list[int], b: list[int]) -> list[int]:
    q = _Q
    return [(x - y) % q for x, y in zip(a, b)]


def _poly_pointwise(a: list[int], b: list[int]) -> list[int]:
    q = _Q
    return [(x * y) % q for x, y in zip(a, b)]


def _mat_vec_ntt(a_hat: list[list[list[int]]], v_hat: list[list[int]]) -> list[list[int]]:
    q = _Q
    out: list[list[int]] = []
    for row in a_hat:
        acc = [0] * 256
        for a_ij, v_j in zip(row, v_hat):
            for idx in range(256):
                acc[idx] = (acc[idx] + a_ij[idx] * v_j[idx]) % q
        out.append(acc)
    return out


def _mod_pm(r: int, alpha: int) -> int:
    r0 = r % alpha
    if r0 > (alpha >> 1):
        r0 -= alpha
    return r0


def _inf_norm_poly(poly: list[int]) -> int:
    q = _Q
    half = q >> 1
    mx = 0
    for c in poly:
        v = c % q
        if v > half:
            v = q - v
        if v > mx:
            mx = v
    return mx


def _inf_norm_vec(vec: list[list[int]]) -> int:
    return max(_inf_norm_poly(p) for p in vec)


def _power2round(r: int) -> tuple[int, int]:
    r_plus = r % _Q
    r0 = _mod_pm(r_plus, 1 << _D)
    r1 = (r_plus - r0) >> _D
    return r1, r0


def _decompose(r: int) -> tuple[int, int]:
    r_plus = r % _Q
    two_g2 = 2 * _GAMMA2
    r0 = _mod_pm(r_plus, two_g2)
    if r_plus - r0 == _Q - 1:
        return 0, r0 - 1
    return (r_plus - r0) // two_g2, r0


def _high_bits(r: int) -> int:
    return _decompose(r)[0]


def _low_bits(r: int) -> int:
    return _decompose(r)[1]


def _make_hint(z: int, r: int) -> int:
    r1 = _high_bits(r)
    v1 = _high_bits((r + z) % _Q)
    return 1 if r1 != v1 else 0


def _use_hint(h: int, r: int) -> int:
    m = (_Q - 1) // (2 * _GAMMA2)  # 16
    r1, r0 = _decompose(r)
    if h == 1:
        if r0 > 0:
            return (r1 + 1) % m
        return (r1 - 1) % m
    return r1


def _rej_ntt_poly(rho: bytes, s_byte: int, r_byte: int) -> list[int]:
    # FIPS 204 Algorithm 30: RejNTTPoly(rho || s || r)
    xof = hashlib.shake_128(rho + bytes((s_byte, r_byte)))
    stream_len = 900
    while True:
        buf = xof.digest(stream_len)
        a: list[int] = []
        pos = 0
        q = _Q
        while len(a) < 256 and pos + 3 <= len(buf):
            val = buf[pos] | (buf[pos + 1] << 8) | ((buf[pos + 2] & 0x7F) << 16)
            pos += 3
            if val < q:
                a.append(val)
        if len(a) == 256:
            return a
        stream_len += 300


def _expand_a(rho: bytes) -> list[list[list[int]]]:
    return [[_rej_ntt_poly(rho, s, r) for s in range(_L)] for r in range(_K)]


def _rej_bounded_poly(rho_prime: bytes, nonce: int) -> list[int]:
    # FIPS 204 Algorithm 31: RejBoundedPoly for eta = 4
    xof = hashlib.shake_256(rho_prime + nonce.to_bytes(2, "little"))
    stream_len = 400
    while True:
        buf = xof.digest(stream_len)
        a: list[int] = []
        for byte in buf:
            z0 = byte & 0x0F
            z1 = byte >> 4
            if z0 < 9:
                a.append(4 - z0)
                if len(a) == 256:
                    return a
            if z1 < 9:
                a.append(4 - z1)
                if len(a) == 256:
                    return a
        stream_len += 200


def _expand_s(rho_prime: bytes) -> tuple[list[list[int]], list[list[int]]]:
    s1 = [_rej_bounded_poly(rho_prime, r) for r in range(_L)]
    s2 = [_rej_bounded_poly(rho_prime, _L + r) for r in range(_K)]
    return s1, s2


def _bit_pack_unsigned(poly: list[int], bits: int) -> bytes:
    acc = 0
    shift = 0
    mask = (1 << bits) - 1
    for c in poly:
        acc |= (c & mask) << shift
        shift += bits
    return acc.to_bytes(32 * bits, "little")


def _bit_unpack_unsigned(data: bytes, bits: int) -> list[int]:
    acc = int.from_bytes(data, "little")
    mask = (1 << bits) - 1
    out = [0] * 256
    for i in range(256):
        out[i] = acc & mask
        acc >>= bits
    return out


def _bit_pack_signed(poly: list[int], b_bound: int, bits: int) -> bytes:
    # Encodes b_bound - c into `bits`-bit unsigned integer
    return _bit_pack_unsigned([b_bound - c for c in poly], bits)


def _bit_unpack_signed(data: bytes, b_bound: int, bits: int) -> list[int]:
    return [b_bound - v for v in _bit_unpack_unsigned(data, bits)]


def _expand_mask(rho_prime: bytes, mu: int) -> list[list[int]]:
    # FIPS 204 Algorithm 34: ExpandMask for gamma1 = 2^19 (20 bits/coeff -> 640 bytes)
    out: list[list[int]] = []
    for r in range(_L):
        buf = hashlib.shake_256(rho_prime + (mu + r).to_bytes(2, "little")).digest(640)
        out.append(_bit_unpack_signed(buf, _GAMMA1, 20))
    return out


def _sample_in_ball(rho: bytes) -> list[int]:
    # FIPS 204 Algorithm 29: SampleInBall
    xof = hashlib.shake_256(rho)
    stream_len = 272
    while True:
        buf = xof.digest(stream_len)
        signs = int.from_bytes(buf[:8], "little")
        c = [0] * 256
        pos = 8
        ok = True
        for i in range(256 - _TAU, 256):
            while pos < len(buf) and buf[pos] > i:
                pos += 1
            if pos >= len(buf):
                ok = False
                break
            j = buf[pos]
            pos += 1
            c[i] = c[j]
            c[j] = -1 if (signs & 1) else 1
            signs >>= 1
        if ok:
            return c
        stream_len += 136


def _pk_encode(rho: bytes, t1: list[list[int]]) -> bytes:
    return rho + b"".join(_bit_pack_unsigned(p, 10) for p in t1)


def _pk_decode(pk: bytes) -> tuple[bytes, list[list[int]]]:
    rho = pk[:32]
    t1 = [_bit_unpack_unsigned(pk[32 + 320 * i : 32 + 320 * (i + 1)], 10) for i in range(_K)]
    return rho, t1


def _sk_encode(
    rho: bytes,
    k_key: bytes,
    tr: bytes,
    s1: list[list[int]],
    s2: list[list[int]],
    t0: list[list[int]],
) -> bytes:
    # For eta = 4: 4 bits/coeff (128 bytes/poly); for d = 13: 13 bits/coeff (416 bytes/poly)
    parts = [rho, k_key, tr]
    for p in s1:
        parts.append(_bit_pack_signed(p, _ETA, 4))
    for p in s2:
        parts.append(_bit_pack_signed(p, _ETA, 4))
    for p in t0:
        parts.append(_bit_pack_signed(p, 1 << (_D - 1), _D))
    return b"".join(parts)


def _sk_decode(sk: bytes):
    rho = sk[0:32]
    k_key = sk[32:64]
    tr = sk[64:128]
    off = 128
    s1: list[list[int]] = []
    for _ in range(_L):
        s1.append(_bit_unpack_signed(sk[off : off + 128], _ETA, 4))
        off += 128
    s2: list[list[int]] = []
    for _ in range(_K):
        s2.append(_bit_unpack_signed(sk[off : off + 128], _ETA, 4))
        off += 128
    t0: list[list[int]] = []
    for _ in range(_K):
        t0.append(_bit_unpack_signed(sk[off : off + 416], 1 << (_D - 1), _D))
        off += 416
    return rho, k_key, tr, s1, s2, t0


def _w1_encode(w1: list[list[int]]) -> bytes:
    # For ML-DSA-65: gamma2 = (q-1)/32 => w1 coeffs in [0..15] (4 bits/coeff)
    return b"".join(_bit_pack_unsigned(p, 4) for p in w1)


def _hint_bit_pack(h: list[list[int]]) -> bytes:
    y = bytearray(_OMEGA + _K)
    index = 0
    for i in range(_K):
        for j in range(256):
            if h[i][j] != 0:
                y[index] = j
                index += 1
        y[_OMEGA + i] = index
    return bytes(y)


def _hint_bit_unpack(y: bytes) -> list[list[int]] | None:
    if len(y) != _OMEGA + _K:
        return None
    h = [[0] * 256 for _ in range(_K)]
    index = 0
    for i in range(_K):
        limit = y[_OMEGA + i]
        if limit < index or limit > _OMEGA:
            return None
        first = index
        while index < limit:
            if index > first and y[index - 1] >= y[index]:
                return None
            h[i][y[index]] = 1
            index += 1
    for i in range(index, _OMEGA):
        if y[i] != 0:
            return None
    return h


def _sig_encode(c_tilde: bytes, z: list[list[int]], h: list[list[int]]) -> bytes:
    # z coefficients packed centered around gamma1 in 20 bits (640 bytes/poly)
    z_bytes = b"".join(
        _bit_pack_signed([_mod_pm(c, _Q) for c in poly], _GAMMA1, 20) for poly in z
    )
    return c_tilde + z_bytes + _hint_bit_pack(h)


def _sig_decode(sig: bytes) -> tuple[bytes, list[list[int]], list[list[int]] | None]:
    c_tilde = sig[:_C_TILDE_BYTES]
    off = _C_TILDE_BYTES
    z: list[list[int]] = []
    for _ in range(_L):
        z.append(_bit_unpack_signed(sig[off : off + 640], _GAMMA1, 20))
        off += 640
    h = _hint_bit_unpack(sig[off:])
    return c_tilde, z, h


def _encode_context_message(message: bytes, context: bytes) -> bytes:
    if len(context) > 255:
        raise ValueError("ML-DSA context length exceeds 255 bytes")
    return b"\x00" + bytes((len(context),)) + context + message


def keygen_internal(xi: bytes) -> tuple[bytes, bytes]:
    if len(xi) != 32:
        raise ValueError("ML-DSA-65 seed xi must be 32 bytes")
    expanded = hashlib.shake_256(xi + bytes((_K, _L))).digest(128)
    rho = expanded[0:32]
    rho_prime = expanded[32:96]
    k_key = expanded[96:128]

    a_hat = _expand_a(rho)
    s1, s2 = _expand_s(rho_prime)
    s1_hat = [_ntt(p) for p in s1]
    as1 = [_inv_ntt(p) for p in _mat_vec_ntt(a_hat, s1_hat)]
    t = [_poly_add(as1[i], s2[i]) for i in range(_K)]

    t1: list[list[int]] = []
    t0: list[list[int]] = []
    for poly in t:
        p1: list[int] = []
        p0: list[int] = []
        for coeff in poly:
            r1, r0 = _power2round(coeff)
            p1.append(r1)
            p0.append(r0)
        t1.append(p1)
        t0.append(p0)

    pk = _pk_encode(rho, t1)
    tr = hashlib.shake_256(pk).digest(64)
    sk = _sk_encode(rho, k_key, tr, s1, s2, t0)
    return pk, sk


def keygen() -> tuple[bytes, bytes]:
    """Generate an ML-DSA-65 (public_key, secret_key) pair."""
    return keygen_internal(os.urandom(32))


def sign(secret_key: bytes, message: bytes, context: bytes = b"") -> bytes:
    """Sign message with ML-DSA-65 and optional FIPS 204 context (<= 255 bytes)."""
    if not isinstance(secret_key, (bytes, bytearray, memoryview)):
        raise TypeError("secret_key must be bytes")
    if not isinstance(message, (bytes, bytearray, memoryview)):
        raise TypeError("message must be bytes")
    if not isinstance(context, (bytes, bytearray, memoryview)):
        raise TypeError("context must be bytes")

    sk = bytes(secret_key)
    msg = bytes(message)
    ctx = bytes(context)
    if len(sk) != SECRET_KEY_SIZE:
        raise ValueError("Invalid ML-DSA-65 secret key size")

    m_prime = _encode_context_message(msg, ctx)
    rho, k_key, tr, s1, s2, t0 = _sk_decode(sk)

    s1_hat = [_ntt(p) for p in s1]
    s2_hat = [_ntt(p) for p in s2]
    t0_hat = [_ntt(p) for p in t0]
    a_hat = _expand_a(rho)

    mu = hashlib.shake_256(tr + m_prime).digest(64)
    rnd = os.urandom(32)
    rho_pp = hashlib.shake_256(k_key + rnd + mu).digest(64)

    kappa = 0
    while True:
        y = _expand_mask(rho_pp, kappa)
        kappa += _L

        y_hat = [_ntt(p) for p in y]
        w = [_inv_ntt(p) for p in _mat_vec_ntt(a_hat, y_hat)]
        w1 = [[_high_bits(c) for c in poly] for poly in w]

        c_tilde = hashlib.shake_256(mu + _w1_encode(w1)).digest(_C_TILDE_BYTES)
        c_poly = _sample_in_ball(c_tilde)
        c_hat = _ntt(c_poly)

        cs1 = [_inv_ntt(_poly_pointwise(c_hat, s1_hat[i])) for i in range(_L)]
        cs2 = [_inv_ntt(_poly_pointwise(c_hat, s2_hat[i])) for i in range(_K)]

        z = [_poly_add(y[i], cs1[i]) for i in range(_L)]
        w_minus_cs2 = [_poly_sub(w[i], cs2[i]) for i in range(_K)]
        r0 = [[_low_bits(c) for c in poly] for poly in w_minus_cs2]

        if _inf_norm_vec(z) >= _GAMMA1 - _BETA or _inf_norm_vec(r0) >= _GAMMA2 - _BETA:
            continue

        ct0 = [_inv_ntt(_poly_pointwise(c_hat, t0_hat[i])) for i in range(_K)]
        if _inf_norm_vec(ct0) >= _GAMMA2:
            continue

        h: list[list[int]] = []
        hint_ones = 0
        for i in range(_K):
            neg_ct0 = [(-c) % _Q for c in ct0[i]]
            w_sub_cs2_add_ct0 = _poly_add(w_minus_cs2[i], ct0[i])
            row_h: list[int] = []
            for j in range(256):
                bit = _make_hint(neg_ct0[j], w_sub_cs2_add_ct0[j])
                row_h.append(bit)
                hint_ones += bit
            h.append(row_h)

        if hint_ones > _OMEGA:
            continue

        return _sig_encode(c_tilde, z, h)


def verify(public_key: bytes, message: bytes, signature: bytes, context: bytes = b"") -> None:
    """Verify an ML-DSA-65 signature. Returns None if valid; raises InvalidSignatureError if invalid."""
    if not isinstance(public_key, (bytes, bytearray, memoryview)):
        raise TypeError("public_key must be bytes")
    if not isinstance(message, (bytes, bytearray, memoryview)):
        raise TypeError("message must be bytes")
    if not isinstance(signature, (bytes, bytearray, memoryview)):
        raise TypeError("signature must be bytes")
    if not isinstance(context, (bytes, bytearray, memoryview)):
        raise TypeError("context must be bytes")

    pk = bytes(public_key)
    msg = bytes(message)
    sig = bytes(signature)
    ctx = bytes(context)

    if len(pk) != PUBLIC_KEY_SIZE or len(sig) != SIGNATURE_SIZE:
        raise InvalidSignatureError("Invalid ML-DSA-65 key or signature length")

    m_prime = _encode_context_message(msg, ctx)
    rho, t1 = _pk_decode(pk)
    c_tilde, z, h = _sig_decode(sig)
    if h is None:
        raise InvalidSignatureError("Malformed ML-DSA-65 hint encoding")
    if _inf_norm_vec(z) >= _GAMMA1 - _BETA:
        raise InvalidSignatureError("ML-DSA-65 z norm exceeds bound")

    a_hat = _expand_a(rho)
    tr = hashlib.shake_256(pk).digest(64)
    mu = hashlib.shake_256(tr + m_prime).digest(64)

    c_hat = _ntt(_sample_in_ball(c_tilde))
    z_hat = [_ntt(p) for p in z]
    az_hat = _mat_vec_ntt(a_hat, z_hat)

    t1_scaled_hat = [_ntt([(c << _D) % _Q for c in poly]) for poly in t1]
    w_approx: list[list[int]] = []
    for i in range(_K):
        ct1 = _poly_pointwise(c_hat, t1_scaled_hat[i])
        w_approx.append(_inv_ntt(_poly_sub(az_hat[i], ct1)))

    w1_prime = [[_use_hint(h[i][j], w_approx[i][j]) for j in range(256)] for i in range(_K)]
    c_tilde_prime = hashlib.shake_256(mu + _w1_encode(w1_prime)).digest(_C_TILDE_BYTES)
    if not hmac.compare_digest(c_tilde, c_tilde_prime):
        raise InvalidSignatureError("ML-DSA-65 signature verification failed")
    return None
