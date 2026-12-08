import importlib.util
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

MODULE = Path(__file__).resolve().parents[1] / "device" / "node_agent" / "nexus_node_agent.py"
spec = importlib.util.spec_from_file_location("nexus_node_agent", MODULE)
agent = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = agent
spec.loader.exec_module(agent)

class NodeAgentTests(unittest.TestCase):
    def test_hmac_is_deterministic_and_binds_payload(self):
        payload = {"device_name": "test", "health": "OK"}
        first = agent.heartbeat_signature("secret", "1800000000", "ab" * 16, payload)
        self.assertEqual(first, agent.heartbeat_signature("secret", "1800000000", "ab" * 16, payload))
        self.assertNotEqual(first, agent.heartbeat_signature("secret", "1800000000", "ab" * 16, {"device_name": "other", "health": "OK"}))

    def test_metadata_is_minimal_and_has_no_location_fields(self):
        data = agent.device_metadata()
        self.assertIn("device_name", data)
        self.assertIn("capabilities", data)
        self.assertNotIn("gps", data)
        self.assertNotIn("bluetooth", data)
        self.assertNotIn("mac_address", data)
        self.assertNotIn("ip_address", data)

    def test_software_revision_override_is_reported(self):
        with patch.dict(os.environ, {"NEXUS_SOFTWARE_REVISION": "a" * 40, "NEXUS_REPOSITORY": "owner/repo"}):
            data = agent.device_metadata()
            self.assertEqual(data["software_revision"], "a" * 40)
            self.assertEqual(data["repository"], "owner/repo")

    def test_remote_mesh_requires_https(self):
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            agent.validate_base_url("http://mesh.example")
        self.assertEqual(agent.validate_base_url("https://mesh.example"), "https://mesh.example")
        self.assertEqual(agent.validate_base_url("http://127.0.0.1:8787"), "http://127.0.0.1:8787")

if __name__ == "__main__":
    unittest.main()
