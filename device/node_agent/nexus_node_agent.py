#!/usr/bin/env python3
"""NEXUS device node agent: explicit enrollment + signed heartbeat. Python 3.10+, stdlib only."""
from __future__ import annotations
import argparse
import hashlib
import hmac
import json
import os
import platform
import secrets
import signal
import subprocess
import sys
from pathlib import Path
import time
import urllib.error
import urllib.request
from typing import Any

AGENT_VERSION = "1.0.0"
MAX_RESPONSE = 64 * 1024

def canonical(value: Any) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")

def validate_base_url(value: str) -> str:
    from urllib.parse import urlparse
    parsed = urlparse(value)
    if parsed.scheme != "https" and parsed.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise ValueError("NEXUS_MESH_URL must use HTTPS outside localhost")
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("invalid NEXUS_MESH_URL")
    return value.rstrip("/")

def current_software_revision() -> str:
    configured = os.environ.get("NEXUS_SOFTWARE_REVISION", "").strip()
    if configured:
        return configured[:64]
    repository_root = Path(__file__).resolve().parents[2]
    try:
        result = subprocess.run(
            ["git", "-C", str(repository_root), "rev-parse", "HEAD"],
            capture_output=True, text=True, check=True, timeout=2,
        )
        revision = result.stdout.strip()
        return revision if 7 <= len(revision) <= 64 else "unknown"
    except (OSError, subprocess.SubprocessError):
        return "unknown"

def device_metadata() -> dict[str, Any]:
    caps = [x.strip() for x in os.environ.get("NEXUS_NODE_CAPABILITIES", "mesh.heartbeat").split(",") if x.strip()]
    return {
        "device_name": platform.node()[:80] or "unnamed-device",
        "platform": sys.platform[:40],
        "architecture": platform.machine()[:32],
        "agent_version": AGENT_VERSION,
        "repository": os.environ.get("NEXUS_REPOSITORY", "Azazeleous/The-Mint")[:120],
        "software_revision": current_software_revision(),
        "capabilities": sorted(set(caps))[:32],
        "health": "OK",
    }

def request_json(url: str, payload: dict[str, Any], headers: dict[str, str], timeout: float = 10) -> dict[str, Any]:
    body = canonical(payload)
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json", "Accept": "application/json", **headers}, method="POST")
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            raise urllib.error.HTTPError(req.full_url, code, "redirect refused", headers, fp)
    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(req, timeout=timeout) as response:
            raw = response.read(MAX_RESPONSE + 1)
            if len(raw) > MAX_RESPONSE:
                raise ValueError("mesh response exceeds size limit")
            result = json.loads(raw.decode("utf-8"))
            if not isinstance(result, dict):
                raise ValueError("mesh response must be a JSON object")
            return result
    except urllib.error.HTTPError as exc:
        detail = exc.read(2048).decode("utf-8", "replace")
        raise RuntimeError(f"mesh HTTP {exc.code}: {detail}") from exc

def enroll(base_url: str, node_id: str, admin_token: str) -> dict[str, Any]:
    if not admin_token:
        raise ValueError("NEXUS_MESH_ADMIN_TOKEN is required for explicit enrollment")
    return request_json(
        base_url + "/v1/nodes/enroll",
        {"node_id": node_id, "metadata": device_metadata()},
        {"Authorization": "Bearer " + admin_token},
    )

def heartbeat_signature(token: str, timestamp: str, nonce: str, payload: dict[str, Any]) -> str:
    message = timestamp.encode("ascii") + b"\n" + nonce.encode("ascii") + b"\n" + canonical(payload)
    return hmac.new(token.encode("utf-8"), message, hashlib.sha256).hexdigest()

def send_heartbeat(base_url: str, node_id: str, token: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    if not node_id or not token:
        raise ValueError("NEXUS_NODE_ID and NEXUS_NODE_TOKEN are required")
    body = payload if payload is not None else device_metadata()
    timestamp = str(int(time.time()))
    nonce = secrets.token_hex(16)
    signature = heartbeat_signature(token, timestamp, nonce, body)
    return request_json(
        base_url + "/v1/nodes/heartbeat",
        body,
        {
            "X-Node-ID": node_id,
            "X-Node-Timestamp": timestamp,
            "X-Node-Nonce": nonce,
            "X-Node-Signature": signature,
        },
    )

def main() -> int:
    parser = argparse.ArgumentParser(description="NEXUS local-first device node agent")
    parser.add_argument("--enroll", action="store_true", help="request an operator-authorized one-time node credential")
    parser.add_argument("--once", action="store_true", help="send one signed heartbeat")
    parser.add_argument("--run", action="store_true", help="send periodic signed heartbeats")
    parser.add_argument("--interval", type=int, default=60)
    args = parser.parse_args()
    try:
        base = validate_base_url(os.environ.get("NEXUS_MESH_URL", ""))
        node_id = os.environ.get("NEXUS_NODE_ID", "")
        if args.enroll:
            result = enroll(base, node_id, os.environ.get("NEXUS_MESH_ADMIN_TOKEN", ""))
            # This is the one-time credential handoff; do not write it to logs or a repository.
            print(json.dumps(result, separators=(",", ":")))
            return 0
        if args.once:
            print(json.dumps(send_heartbeat(base, node_id, os.environ.get("NEXUS_NODE_TOKEN", "")), separators=(",", ":")))
            return 0
        if args.run:
            if args.interval < 15 or args.interval > 3600:
                raise ValueError("--interval must be between 15 and 3600 seconds")
            running = True
            def stop(_signum, _frame):
                nonlocal running
                running = False
            signal.signal(signal.SIGINT, stop)
            if hasattr(signal, "SIGTERM"):
                signal.signal(signal.SIGTERM, stop)
            while running:
                try:
                    print(json.dumps(send_heartbeat(base, node_id, os.environ.get("NEXUS_NODE_TOKEN", "")), separators=(",", ":")), flush=True)
                except Exception as exc:
                    print(f"NEXUS node heartbeat unavailable: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
                for _ in range(args.interval):
                    if not running:
                        break
                    time.sleep(1)
            return 0
        parser.print_help()
        return 2
    except Exception as exc:
        print(f"NEXUS node agent: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1

if __name__ == "__main__":
    raise SystemExit(main())
