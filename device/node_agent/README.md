# NEXUS Device Node Agent

A small Python 3.10+ standard-library worker agent for signed device heartbeats. Enrollment is a separate gateway-only operation.

## Trust model

- GitHub authentication authorizes repository access and release provenance; it is **not** a device credential.
- An operator enrolls each device from the gateway using CRYPTIC's gateway-only integrations/neutronality/enroll_node.py CLI. The worker agent never receives the mesh admin bearer token.
- The server returns a per-device credential exactly once. Store it in the device OS secret store or a protected environment injection; never commit it, put it in a repository, or share it across nodes.
- The node sends HMAC-SHA256 signed heartbeats with timestamp and single-use nonce. The server rejects stale timestamps, replayed nonces, unknown devices, and revoked devices. Each heartbeat also reports the repository slug and checked-out Git commit (or `unknown`); after a `git pull`, the next heartbeat detects the revision change and appends a `mesh.node.software_revision_changed` alert.
- Discovery never enrolls or authorizes a device. Downloading or cloning this repository does not silently join the cluster.

## Configure

Set these environment variables:

- `NEXUS_MESH_URL`: local endpoint such as `http://127.0.0.1:8787`, or an HTTPS endpoint through an explicitly configured VPN/TLS tunnel.
- `NEXUS_NODE_ID`: stable unique ID, e.g. `node-samsung-a15`.
- `NEXUS_NODE_TOKEN`: per-device credential provisioned by the gateway operator, supplied from the OS secret store.
- `NEXUS_NODE_CAPABILITIES`: optional comma-separated capability declarations. Capabilities are labels, not permission grants.
- `NEXUS_REPOSITORY`: optional `owner/repository` label for the checked-out project. Default: `Azazeleous/The-Mint`.
- `NEXUS_SOFTWARE_REVISION`: optional explicit commit hash override; otherwise the agent reads the local Git HEAD. GitHub ZIP downloads have no .git metadata, so set this to the exact commit SHA shown for the downloaded archive.

## Enroll from the gateway

Run CRYPTIC's gateway-only integrations/neutronality/enroll_node.py CLI on the NEXUS gateway. It reads the protected local data/api.token file and writes a one-time per-device credential to a mode-0600 file. Transfer that file to the target device through a trusted local channel, then inject the token into the device OS secret store. Never copy the gateway admin token to a worker.

## Run on the device

    python device/node_agent/nexus_node_agent.py --once
    python device/node_agent/nexus_node_agent.py --run --interval 60

The worker agent cannot enroll devices and never accepts the mesh admin bearer token. It reports only device name, OS/platform, architecture, agent version, declared capability labels, repository slug, checked-out commit, and coarse health. It does not collect GPS, Bluetooth identifiers/RSSI, MAC addresses, IP addresses, microphone, camera, contacts, or user activity.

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


## Android / Termux boot integration

This is opt-in and requires Termux:Boot to be installed and launched once. After explicit operator enrollment, store the node environment in the Termux app-private home directory at ~/.config/nexus/node.env with mode 0600. Do not commit it or paste credentials into shell history.

Example environment file (replace values locally; never commit this file):

    NEXUS_MESH_URL=https://YOUR_HOME_GATEWAY_TAILNET_NAME
    NEXUS_NODE_ID=node-samsung-a15
    NEXUS_NODE_TOKEN=REPLACE_WITH_PER_DEVICE_CREDENTIAL
    NEXUS_REPOSITORY=Azazeleous/The-Mint

Install the launcher after cloning this repository:

    mkdir -p ~/.termux/boot ~/.config/nexus
    chmod 700 ~/.config/nexus
    chmod 600 ~/.config/nexus/node.env
    chmod +x device/node_agent/termux-boot.sh
    ln -sf "$PWD/device/node_agent/termux-boot.sh" ~/.termux/boot/90-nexus-node

Replace the tailnet hostname with the actual HTTPS name of the home gateway. The launcher starts periodic heartbeats only when the environment file exists and contains all required values. It does not enroll the device, install updates, enable GPS/Bluetooth, create a VPN, or alter tethering. Android background execution and battery optimization may still suspend the process; inspect ~/.nexus/logs/node-agent.log when diagnosing.


## Example: enroll the Samsung from the home gateway

Run this on the gateway host, not on the phone. Replace device metadata if the device differs:

    python /opt/cryptic/integrations/neutronality/enroll_node.py \
      --node-id node-samsung-a15 \
      --device-name "Samsung Galaxy A15" \
      --platform android-termux \
      --architecture aarch64 \
      --repository Azazeleous/The-Mint \
      --capability mesh.heartbeat \
      --capability mesh.mobile

The gateway CLI reads its protected local API token file and writes the one-time device credential to ~/.nexus/enrollments/node-samsung-a15.json with mode 0600. Transfer that file to the phone using an authenticated local channel, then set NEXUS_NODE_TOKEN from its credential field in the phone's app-private node.env. Delete the transfer copy after provisioning. Do not copy the gateway's api.token file to the phone.
