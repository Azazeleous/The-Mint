# CRYPTIC Telecommunications Network — Design v1

## Objective

Provide a sovereign, multi-device communications fabric connecting home infrastructure, mobile devices, OpenWrt routing, backup storage, and authorized compute nodes. The network separates device identity, control messages, data transport, and internet routing.

## Planes

| Plane | Function | Authority |
|---|---|---|
| Identity | NEXUS enrollment and per-device credentials | Local operator |
| Control | Heartbeats, alerts, node inventory, signed release metadata | NEXUS gateway |
| Compute | Mining and bounded worker jobs | Per-job policy |
| Data | Backups, snapshots, file access | Separate storage credentials |
| Transport | WireGuard/Tailscale overlay and LAN routing | Network administrator |
| Proximity | Optional GPS/BLE measurements | Device owner consent |

## Topology

    GITHUB / RELEASE PROVENANCE
                 |
          signed manifest
                 |
         CRYPTIC control plane
                 |
       HOME NEXUS GATEWAY / SERVER
          /         |          \
         /          |           \
    BACKUP/NAS   OPENWRT      COMPUTE
    RESTORE TEST ROUTER/AP    MINING
         \          |           /
          \         |          /
           PRIVATE VPN OVERLAY
                 |
          MOBILE NODE / SAMSUNG
        Termux • node agent • VPN
                 |
       optional approved relay/tether

## Remote access and VPN

- Prefer WireGuard or Tailscale for authenticated remote access to the home network. Keep the NEXUS service bound to loopback or private LAN; use a VPN/TLS tunnel for remote API access.
- A home exit node lets a mobile device route its internet traffic through the home internet connection. This is the straightforward away-from-home use case.
- The reverse direction is possible through an explicitly advertised Android exit node: the home server or another authorized tailnet device selects the Samsung as its exit node, thereby using the phone's current uplink. This is not the same as Bluetooth tethering; it is an authenticated VPN route and may be battery-intensive.
- Sending a phone's cellular uplink back to the home router is a different topology: the phone must establish an outbound VPN tunnel to home, and the home router must route/NAT selected clients through that tunnel. Android tethering/VPN-sharing behavior and carrier policy can prevent this. Do not assume ordinary Tailscale connectivity automatically makes the phone a router.
- A cloud relay may broker authenticated control traffic or provide a rendezvous point. It is not automatically a general-purpose internet gateway; user traffic needs explicit routing, bandwidth policy, and provider authorization.

## OpenWrt and relay links

- Use supported OpenWrt interfaces and explicit firewall zones for LAN, WAN, VPN, and any tethered uplink.
- For Wi-Fi extension, choose a supported 802.11s mesh, WDS, or routed relay mode based on the exact radio/driver. A "ping-pong beacon" is a discovery/measurement concept, not a replacement for a routed backhaul.
- Bluetooth PAN can provide a low-bandwidth point-to-point link when both endpoints support the required profile. It is not a transparent Wi-Fi extender and does not itself create an Ethernet bridge. The R6080 has no USB port, so do not design a direct USB tether path through that router.
- Hardware constraint for the planned NETGEAR R6080: the OpenWrt device page lists no USB port, 8 MiB flash, 64 MiB RAM, and a 10/100 Ethernet switch. It cannot accept direct USB tether from the Samsung, and should not be assumed capable of hosting a heavy VPN/control-plane stack. OpenWrt lists the R6080 as an 8 MiB flash / 64 MiB RAM device with no USB port and a 10/100 Ethernet switch; OpenWrt's hardware guidance warns against 8/64 devices for current secure deployments. It can be flashed using nmrpflash over direct Ethernet, but it should be treated as a lab/legacy AP only after exact-revision validation—not the sovereign gateway, VPN host, backup server, or mining node. Place Tailscale/WireGuard and the NEXUS gateway on the home server instead.
- For an away-from-home mobile uplink, Tailscale documents Android subnet-router and exit-node modes, but warns that mobile subnet routing can significantly affect battery life. An Android exit node can be an opt-in path for selected tailnet devices to use the phone's internet connection; Tailscale currently implements Android exit-node routing in userspace and warns that performance may be poor and battery use high. Treat it as an opportunistic, powered-on relay—not a permanent high-throughput home WAN. Verify Android routing/tether behavior and carrier policy before using it as the home's uplink.
- Apply per-node bandwidth quotas, firewall policy, DNS policy, health checks, and route failover. Never bridge an untrusted discovered device into the LAN automatically.

## HTTPFS and remote file access

HTTPFS/FUSE-style mounts expose remote objects as a local filesystem view; they do not provide encryption, identity, routing, or an internet connection by themselves. Put file access over the VPN and use a transport such as HTTPS/WebDAV, SFTP, or an authenticated object gateway. Keep SMB/NFS on the private LAN/VPN only. Use read-only mounts for archival data unless a workflow explicitly needs write access.

## GPS and Bluetooth proximity

- GPS is a device's own satellite-based location estimate, subject to accuracy and availability.
- BLE RSSI is a noisy proximity measurement. Reliable indoor triangulation needs multiple known anchors, calibrated placement, time synchronization, confidence/error bounds, and consent from participating devices.
- v1 node heartbeats intentionally exclude GPS coordinates, BLE identifiers, RSSI, MAC addresses, and IP addresses.
- Future location events must be separately opt-in, encrypted, purpose-limited, short-retention, and visible in the device UI. Never use proximity alone to authorize a device or network route.

## Backup server baseline

- Designate one always-on home node as the primary backup target and a second physically/logically separate target for offsite copies.
- Use encrypted, versioned backup tooling such as restic to an SFTP/object repository with separate repository credentials.
- Keep backup credentials out of GitHub and node-agent heartbeats.
- Record snapshot ID, source revision, artifact digest, and restore-test result in the receipt ledger.
- Schedule periodic restore tests. A successful upload is not a verified backup until restoration succeeds.

## Node bootstrap and automatic status

1. Clone or download the repository; review the release manifest and bootstrap script.
2. Operator explicitly approves the device and enrolls it with the local NEXUS gateway.
3. The device receives a unique credential once; place it in the OS secret store.
4. Start the NEXUS node agent as a user/system service.
5. Every heartbeat reports node identity, platform, capability labels, health, repository slug, and checked-out Git commit.
6. After a git pull, the next heartbeat reports the new commit. The gateway emits mesh.node.software_revision_changed and exposes it through authenticated GET /v1/nodes/alerts.
7. A local verifier checks device reachability, release signature, repository allowlist, artifact digest, compatibility, and health before staging an update.
8. Promotion requires local self-tests and a rollback target. The alert never executes or installs code.

## Linux service example

Use a root-owned environment file with mode 0600 and a dedicated unprivileged service account. The file contains only the node URL, node ID, and per-device token; never put an admin token or GitHub PAT there.

    [Unit]
    Description=NEXUS Device Node Agent
    After=network-online.target
    Wants=network-online.target

    [Service]
    Type=simple
    User=nexus-node
    Group=nexus-node
    EnvironmentFile=/etc/nexus/node.env
    WorkingDirectory=/opt/nexus/The-Mint
    ExecStart=/usr/bin/python3 /opt/nexus/The-Mint/device/node_agent/nexus_node_agent.py --run --interval 60
    Restart=on-failure
    RestartSec=10
    NoNewPrivileges=true
    PrivateTmp=true
    ProtectSystem=strict
    ProtectHome=true
    ReadWritePaths=/var/lib/nexus-node

    [Install]
    WantedBy=multi-user.target

The service file is a template. Create the service account, secret file, directory permissions, and installation path deliberately; do not enable it blindly on every device.

## Mobile node notes

On Android, the agent can run in Termux after Python and the repository are installed. An optional Termux:Boot script can start it after device boot, but the user must first install/enable Termux:Boot and configure the node credential securely. Respect Android background execution, battery optimization, data caps, and explicit user consent. GPS/BLE adapters are not part of this v1 agent.

## Activation gates

- Device registry and heartbeat CI pass.
- Per-node credentials are unique, revocable, and never stored in Git.
- VPN routes and firewall policy are tested from both home and away networks.
- Backup restore tests pass.
- OpenWrt tether/relay interface is proven on the actual hardware.
- Location/proximity is disabled until a separate consented implementation is reviewed.
- Mining workers receive bounded jobs only after profile conformance, receipt replay, and upstream acceptance paths are verified.
