"""Exact NIST FIPS 197 AES + NIST SP 800-38D AES-GCM (AEAD) in pure Python stdlib."""
from __future__ import annotations

import hmac
import os
from typing import Optional

from ....exceptions import InvalidTag

# Standard FIPS 197 AES S-Box
_SBOX = (
    0x63, 0x7C, 0x77, 0x7B, 0xF2, 0x6B, 0x6F, 0xC5, 0x30, 0x01, 0x67, 0x2B, 0xFE, 0xD7, 0xAB, 0x76,
    0xCA, 0x82, 0xC9, 0x7D, 0xFA, 0x59, 0x47, 0xF0, 0xAD, 0xD4, 0xA2, 0xAF, 0x9C, 0xA4, 0x72, 0xC0,
    0xB7, 0xFD, 0x93, 0x26, 0x36, 0x3F, 0xF7, 0xCC, 0x34, 0xA5, 0xE5, 0xF1, 0x71, 0xD8, 0x31, 0x15,
    0x04, 0xC7, 0x23, 0xC3, 0x18, 0x96, 0x05, 0x9A, 0x07, 0x12, 0x80, 0xE2, 0xEB, 0x27, 0xB2, 0x75,
    0x09, 0x83, 0x2C, 0x1A, 0x1B, 0x6E, 0x5A, 0xA0, 0x52, 0x3B, 0xD6, 0xB3, 0x29, 0xE3, 0x2F, 0x84,
    0x53, 0xD1, 0x00, 0xED, 0x20, 0xFC, 0xB1, 0x5B, 0x6A, 0xCB, 0xBE, 0x39, 0x4A, 0x4C, 0x58, 0xCF,
    0xD0, 0xEF, 0xAA, 0xFB, 0x43, 0x4D, 0x33, 0x85, 0x45, 0xF9, 0x02, 0x7F, 0x50, 0x3C, 0x9F, 0xA8,
    0x51, 0xA3, 0x40, 0x8F, 0x92, 0x9D, 0x38, 0xF5, 0xBC, 0xB6, 0xDA, 0x21, 0x10, 0xFF, 0xF3, 0xD2,
    0xCD, 0x0C, 0x13, 0xEC, 0x5F, 0x97, 0x44, 0x17, 0xC4, 0xA7, 0x7E, 0x3D, 0x64, 0x5D, 0x19, 0x73,
    0x60, 0x81, 0x4F, 0xDC, 0x22, 0x2A, 0x90, 0x88, 0x46, 0xEE, 0xB8, 0x14, 0xDE, 0x5E, 0x0B, 0xDB,
    0xE0, 0x32, 0x3A, 0x0A, 0x49, 0x06, 0x24, 0x5C, 0xC2, 0xD3, 0xAC, 0x62, 0x91, 0x95, 0xE4, 0x79,
    0xE7, 0xC8, 0x37, 0x6D, 0x8D, 0xD5, 0x4E, 0xA9, 0x6C, 0x56, 0xF4, 0xEA, 0x65, 0x7A, 0xAE, 0x08,
    0xBA, 0x78, 0x25, 0x2E, 0x1C, 0xA6, 0xB4, 0xC6, 0xE8, 0xDD, 0x74, 0x1F, 0x4B, 0xBD, 0x8B, 0x8A,
    0x70, 0x3E, 0xB5, 0x66, 0x48, 0x03, 0xF6, 0x0E, 0x61, 0x35, 0x57, 0xB9, 0x86, 0xC1, 0x1D, 0x9E,
    0xE1, 0xF8, 0x98, 0x11, 0x69, 0xD9, 0x8E, 0x94, 0x9B, 0x1E, 0x87, 0xE9, 0xCE, 0x55, 0x28, 0xDF,
    0x8C, 0xA1, 0x89, 0x0D, 0xBF, 0xE6, 0x42, 0x68, 0x41, 0x99, 0x2D, 0x0F, 0xB0, 0x54, 0xBB, 0x16,
)

_RCON = (0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1B, 0x36)

# Precomputed GF(2^8) xtime multiplication tables for MixColumns
_XTIME = tuple(((i << 1) ^ 0x1B) & 0xFF if (i & 0x80) else (i << 1) for i in range(256))
_MUL3 = tuple(_XTIME[i] ^ i for i in range(256))


def _expand_aes_key(key: bytes) -> tuple[list[tuple[int, ...]], int]:
    key_len = len(key)
    if key_len == 16:
        nk, nr = 4, 10
    elif key_len == 24:
        nk, nr = 6, 12
    elif key_len == 32:
        nk, nr = 8, 14
    else:
        raise ValueError("AESGCM key must be 128, 192, or 256 bits.")

    words: list[list[int]] = [list(key[i : i + 4]) for i in range(0, key_len, 4)]
    total_words = 4 * (nr + 1)
    for i in range(nk, total_words):
        temp = words[i - 1][:]
        if i % nk == 0:
            temp = [_SBOX[temp[1]] ^ _RCON[i // nk], _SBOX[temp[2]], _SBOX[temp[3]], _SBOX[temp[0]]]
        elif nk > 6 and i % nk == 4:
            temp = [_SBOX[b] for b in temp]
        prev = words[i - nk]
        words.append([prev[0] ^ temp[0], prev[1] ^ temp[1], prev[2] ^ temp[2], prev[3] ^ temp[3]])

    round_keys: list[tuple[int, ...]] = []
    for r in range(nr + 1):
        rk: list[int] = []
        for c in range(4):
            rk.extend(words[r * 4 + c])
        round_keys.append(tuple(rk))
    return round_keys, nr


def _aes_encrypt_block(block: bytes, round_keys: list[tuple[int, ...]], nr: int) -> bytes:
    sbox = _SBOX
    xtime = _XTIME
    mul3 = _MUL3

    rk0 = round_keys[0]
    s0 = block[0] ^ rk0[0];   s1 = block[1] ^ rk0[1];   s2 = block[2] ^ rk0[2];   s3 = block[3] ^ rk0[3]
    s4 = block[4] ^ rk0[4];   s5 = block[5] ^ rk0[5];   s6 = block[6] ^ rk0[6];   s7 = block[7] ^ rk0[7]
    s8 = block[8] ^ rk0[8];   s9 = block[9] ^ rk0[9];   s10 = block[10] ^ rk0[10]; s11 = block[11] ^ rk0[11]
    s12 = block[12] ^ rk0[12]; s13 = block[13] ^ rk0[13]; s14 = block[14] ^ rk0[14]; s15 = block[15] ^ rk0[15]

    for r in range(1, nr):
        # SubBytes + ShiftRows
        a0 = sbox[s0];  a1 = sbox[s5];  a2 = sbox[s10]; a3 = sbox[s15]
        a4 = sbox[s4];  a5 = sbox[s9];  a6 = sbox[s14]; a7 = sbox[s3]
        a8 = sbox[s8];  a9 = sbox[s13]; a10 = sbox[s2]; a11 = sbox[s7]
        a12 = sbox[s12]; a13 = sbox[s1]; a14 = sbox[s6]; a15 = sbox[s11]

        # MixColumns + AddRoundKey
        rk = round_keys[r]
        s0 = xtime[a0] ^ mul3[a1] ^ a2 ^ a3 ^ rk[0]
        s1 = a0 ^ xtime[a1] ^ mul3[a2] ^ a3 ^ rk[1]
        s2 = a0 ^ a1 ^ xtime[a2] ^ mul3[a3] ^ rk[2]
        s3 = mul3[a0] ^ a1 ^ a2 ^ xtime[a3] ^ rk[3]

        s4 = xtime[a4] ^ mul3[a5] ^ a6 ^ a7 ^ rk[4]
        s5 = a4 ^ xtime[a5] ^ mul3[a6] ^ a7 ^ rk[5]
        s6 = a4 ^ a5 ^ xtime[a6] ^ mul3[a7] ^ rk[6]
        s7 = mul3[a4] ^ a5 ^ a6 ^ xtime[a7] ^ rk[7]

        s8 = xtime[a8] ^ mul3[a9] ^ a10 ^ a11 ^ rk[8]
        s9 = a8 ^ xtime[a9] ^ mul3[a10] ^ a11 ^ rk[9]
        s10 = a8 ^ a9 ^ xtime[a10] ^ mul3[a11] ^ rk[10]
        s11 = mul3[a8] ^ a9 ^ a10 ^ xtime[a11] ^ rk[11]

        s12 = xtime[a12] ^ mul3[a13] ^ a14 ^ a15 ^ rk[12]
        s13 = a12 ^ xtime[a13] ^ mul3[a14] ^ a15 ^ rk[13]
        s14 = a12 ^ a13 ^ xtime[a14] ^ mul3[a15] ^ rk[14]
        s15 = mul3[a12] ^ a13 ^ a14 ^ xtime[a15] ^ rk[15]

    rkl = round_keys[nr]
    return bytes((
        sbox[s0] ^ rkl[0],   sbox[s5] ^ rkl[1],   sbox[s10] ^ rkl[2],  sbox[s15] ^ rkl[3],
        sbox[s4] ^ rkl[4],   sbox[s9] ^ rkl[5],   sbox[s14] ^ rkl[6],  sbox[s3] ^ rkl[7],
        sbox[s8] ^ rkl[8],   sbox[s13] ^ rkl[9],  sbox[s2] ^ rkl[10],  sbox[s7] ^ rkl[11],
        sbox[s12] ^ rkl[12], sbox[s1] ^ rkl[13],  sbox[s6] ^ rkl[14],  sbox[s11] ^ rkl[15],
    ))


# GF(2^128) multiplication per NIST SP 800-38D Algorithm 1
_GCM_R = 0xE1000000000000000000000000000000


def _gf128_mul(x: int, y: int) -> int:
    z = 0
    v = y
    for i in range(127, -1, -1):
        if (x >> i) & 1:
            z ^= v
        if v & 1:
            v = (v >> 1) ^ _GCM_R
        else:
            v >>= 1
    return z


def _ghash(h_int: int, aad: bytes, ciphertext: bytes) -> bytes:
    y = 0
    for data in (aad, ciphertext):
        rem = len(data) % 16
        padded = data if rem == 0 else data + b"\x00" * (16 - rem)
        for off in range(0, len(padded), 16):
            block_int = int.from_bytes(padded[off : off + 16], "big")
            y = _gf128_mul(y ^ block_int, h_int)
    len_block = ((len(aad) * 8) << 64) | (len(ciphertext) * 8)
    y = _gf128_mul(y ^ len_block, h_int)
    return y.to_bytes(16, "big")


def _inc32(counter_block: bytes) -> bytes:
    ctr = (int.from_bytes(counter_block[12:16], "big") + 1) & 0xFFFFFFFF
    return counter_block[:12] + ctr.to_bytes(4, "big")


class AESGCM:
    """NIST SP 800-38D AES-GCM authenticated encryption with associated data."""

    def __init__(self, key: bytes):
        if not isinstance(key, (bytes, bytearray, memoryview)):
            raise TypeError("key must be bytes-like")
        key_bytes = bytes(key)
        self._round_keys, self._nr = _expand_aes_key(key_bytes)
        h_block = _aes_encrypt_block(b"\x00" * 16, self._round_keys, self._nr)
        self._h_int = int.from_bytes(h_block, "big")

    @classmethod
    def generate_key(cls, bit_length: int) -> bytes:
        if bit_length not in (128, 192, 256):
            raise ValueError("bit_length must be 128, 192, or 256")
        return os.urandom(bit_length // 8)

    def _compute_j0(self, nonce: bytes) -> bytes:
        if len(nonce) == 0:
            raise ValueError("Nonce must be non-empty")
        if len(nonce) == 12:
            return nonce + b"\x00\x00\x00\x01"
        return _ghash(self._h_int, b"", nonce)

    def _gctr(self, icb: bytes, data: bytes) -> bytes:
        if not data:
            return b""
        out = bytearray(len(data))
        cb = icb
        for off in range(0, len(data), 16):
            ks = _aes_encrypt_block(cb, self._round_keys, self._nr)
            chunk = data[off : off + 16]
            for i in range(len(chunk)):
                out[off + i] = chunk[i] ^ ks[i]
            cb = _inc32(cb)
        return bytes(out)

    def encrypt(
        self,
        nonce: bytes,
        data: bytes,
        associated_data: Optional[bytes],
    ) -> bytes:
        if not isinstance(nonce, (bytes, bytearray, memoryview)):
            raise TypeError("nonce must be bytes-like")
        if not isinstance(data, (bytes, bytearray, memoryview)):
            raise TypeError("data must be bytes-like")
        aad = b"" if associated_data is None else bytes(associated_data)
        nonce_b = bytes(nonce)
        data_b = bytes(data)

        j0 = self._compute_j0(nonce_b)
        ciphertext = self._gctr(_inc32(j0), data_b)
        s = _ghash(self._h_int, aad, ciphertext)
        tag = self._gctr(j0, s)
        return ciphertext + tag

    def decrypt(
        self,
        nonce: bytes,
        data: bytes,
        associated_data: Optional[bytes],
    ) -> bytes:
        if not isinstance(nonce, (bytes, bytearray, memoryview)):
            raise TypeError("nonce must be bytes-like")
        if not isinstance(data, (bytes, bytearray, memoryview)):
            raise TypeError("data must be bytes-like")
        aad = b"" if associated_data is None else bytes(associated_data)
        nonce_b = bytes(nonce)
        data_b = bytes(data)
        if len(data_b) < 16:
            raise InvalidTag("Ciphertext shorter than 16-byte GCM tag")

        ciphertext = data_b[:-16]
        received_tag = data_b[-16:]

        j0 = self._compute_j0(nonce_b)
        s = _ghash(self._h_int, aad, ciphertext)
        expected_tag = self._gctr(j0, s)
        if not hmac.compare_digest(received_tag, expected_tag):
            raise InvalidTag("AES-GCM authentication tag mismatch")

        return self._gctr(_inc32(j0), ciphertext)
