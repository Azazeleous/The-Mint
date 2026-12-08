# Device enrollment

The implemented v1 path is in [node_agent](../node_agent/README.md) and CRYPTIC Neutronality `/v1/nodes/enroll`, `/v1/nodes/heartbeat`, `/v1/nodes/revoke`. Operator authorization is required for each node. Credentials are unique, shown once, and stored in an OS secret store. Heartbeats use HMAC-SHA256, timestamps, one-use nonces, and a 180-second liveness window. Revocation invalidates the credential. GitHub login does not replace local enrollment.
