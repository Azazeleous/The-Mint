#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

SCRIPT_PATH="$(readlink -f "$0")"
REPO_ROOT="$(cd "$(dirname "$SCRIPT_PATH")/../.." && pwd)"
ENV_FILE="$HOME/.config/nexus/node.env"
LOG_DIR="$HOME/.nexus/logs"
LOG_FILE="$LOG_DIR/node-agent.log"

if [[ ! -f "$ENV_FILE" ]]; then
  printf '%s\n' "NEXUS node not started: $ENV_FILE is missing; enroll and configure this device first." >&2
  exit 0
fi

mkdir -p "$LOG_DIR"
chmod 600 "$ENV_FILE"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

: "${NEXUS_MESH_URL:?NEXUS_MESH_URL is required}"
: "${NEXUS_NODE_ID:?NEXUS_NODE_ID is required}"
: "${NEXUS_NODE_TOKEN:?NEXUS_NODE_TOKEN is required}"

if pgrep -f "$REPO_ROOT/device/node_agent/nexus_node_agent.py --run" >/dev/null 2>&1; then
  exit 0
fi

nohup python "$REPO_ROOT/device/node_agent/nexus_node_agent.py" --run --interval 60 >>"$LOG_FILE" 2>&1 </dev/null &
printf 'NEXUS node agent started (pid=%s)\n' "$!"
