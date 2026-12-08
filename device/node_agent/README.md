# NEXUS Device Node Agent

A small Python 3.10+ standard-library agent for explicit enrollment and signed device heartbeats.

## Trust model

- GitHub authentication authorizes repository access and release provenance; it is **not** a device credential.
- An operator with the local mesh admin bearer token explicitly enrolls a device once.
- The server returns a per-device credential exactly once. Store it in the device OS secret store or a protected environment injection; never commit it, put it in a repository, or share it across nodes.
- The node sends HMAC-SHA256 signed heartbeats with timestamp and single-use nonce. The server rejects stale timestamps, replayed nonces, unknown devices, and revoked devices. Each heartbeat also reports the repository slug and checked-out Git commit (or `unknown`); after a `git pull`, the next heartbeat detects the revision change and appends a `mesh.node.software_revision_changed` alert.
- Discovery never enrolls or authorizes a device. Downloading or cloning this repository does not silently join the cluster.

## Configure

Set these environment variables:

- `NEXUS_MESH_URL`: local endpoint such as `http://127.0.0.1:8787`, or an HTTPS endpoint through an explicitly configured VPN/TLS tunnel.
- `NEXUS_NODE_ID`: stable unique ID, e.g. `node-samsung-a15`.
- `NEXUS_MESH_ADMIN_TOKEN`: only for the one-time enrollment command; remove it after enrollment.
- `NEXUS_NODE_TOKEN`: per-device credential returned by enrollment, supplied from the OS secret store.
- `NEXUS_NODE_CAPABILITIES`: optional comma-separated capability declarations. Capabilities are labels, not permission grants.
- `NEXUS_REPOSITORY`: optional `owner/repository` label for the checked-out project. Default: `Azazeleous/The-Mint`.
- `NEXUS_SOFTWARE_REVISION`: optional explicit commit hash override; otherwise the agent reads the local Git HEAD.

## Run

```bash
python device/node_agent/nexus_node_agent.py --enroll
python device/node_agent/nexus_node_agent.py --once
python device/node_agent/nexus_node_agent.py --run --interval 60
```

Enrollment prints a one-time credential to the terminal. Capture it securely, then clear the admin token. The agent reports only device name, OS/platform, architecture, agent version, declared capability labels, and coarse health. It does not collect GPS, Bluetooth identifiers/RSSI, MAC addresses, IP addresses, microphone, camera, contacts, or user activity.

## Network and location extensions

- Use WireGuard/Tailscale or another authenticated VPN for remote home-network access. Do not expose the loopback mesh service directly to the public internet.
- Bluetooth discovery, GPS, and proximity beacons require separate opt-in permissions, purpose-specific retention, and explicit UI indicators. They are not enabled by this agent.
- A device's GPS fix is not Bluetooth triangulation. Indoor proximity estimates require multiple known anchors, calibrated measurements, and consent from participating devices.
- Internet relay/tethering must be an explicit network policy with per-node quotas, routing/firewall rules, and revocation. The agent does not create tunnels, bridge interfaces, mount remote filesystems, or change router configuration.

## Operations

- `GET /v1/nodes` on the local mesh API requires the admin bearer token and returns the node inventory.
- `POST /v1/nodes/revoke` revokes a node credential.
- Heartbeats expire after 180 seconds and become STALE.
- Each node has its own credential and monotonically increasing server-side heartbeat sequence.
