from pathlib import Path
import re
import sys
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from fastapi.testclient import TestClient
from sparse_lab import server
from sparse_lab.messages import MESSAGES, language, text

STATIC = ROOT / "sparse_lab" / "static"


def dictionary_keys(source, lang):
    """Keys of one language block in static/i18n.js."""
    start = source.index(f"\n{lang}: {{")
    end = source.index("\n}", start + 1)
    return set(re.findall(r"\b([a-z][a-z0-9_]*):'", source[start:end]))


class DictionaryTests(unittest.TestCase):
    def setUp(self):
        self.source = (STATIC / "i18n.js").read_text(encoding="utf-8")
        self.vi = dictionary_keys(self.source, "vi")
        self.en = dictionary_keys(self.source, "en")

    def test_languages_have_the_same_keys(self):
        self.assertGreater(len(self.vi), 150)
        self.assertEqual(self.vi - self.en, set())
        self.assertEqual(self.en - self.vi, set())

    def test_every_key_used_by_the_page_exists(self):
        html = (STATIC / "index.html").read_text(encoding="utf-8")
        used = set(re.findall(r'data-i18n(?:-html)?="([a-z0-9_]+)"', html))
        for attr in re.findall(r'data-i18n-attr="([^"]+)"', html):
            used |= {pair.split(":")[1] for pair in attr.split(";")}
        for name in ("app.js", "networks.js"):
            js = (STATIC / name).read_text(encoding="utf-8")
            used |= {k for k in re.findall(r"\bt\('([a-z0-9_]+)'", js) if not k.endswith("_")}
        # Keys built from a prefix plus a model or method name.
        used |= {f"{p}_{m}" for p in ("hero_h1", "hero_p") for m in ("poisson", "springs", "resistors")}
        used |= {f"{p}_{m}" for p in ("note", "net_note") for m in ("jacobi", "gs", "sor", "ssor")}
        used |= {f"status_{s}" for s in ("converged", "maxiter", "cancelled", "time_limit")}
        self.assertEqual(used - self.vi, set())

    def test_placeholders_match_between_languages(self):
        pattern = re.compile(r"\n(vi|en): \{(.*?)\n\}", re.S)
        blocks = {m.group(1): dict(re.findall(r"\b([a-z][a-z0-9_]*):'((?:[^'\\]|\\.)*)'", m.group(2)))
                  for m in pattern.finditer(self.source + "\n}")}
        for key, vi_text in blocks["vi"].items():
            self.assertEqual(set(re.findall(r"\{(\w+)\}", vi_text)),
                             set(re.findall(r"\{(\w+)\}", blocks["en"][key])), key)


class ServerMessageTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(server.app)

    def test_language_choice(self):
        self.assertEqual(language("vi"), "vi")
        self.assertEqual(language("vi-VN,vi;q=0.9"), "vi")
        self.assertEqual(language("en-US"), "en")
        self.assertEqual(language(None), "en")
        for entry in MESSAGES.values():
            self.assertEqual(set(entry), {"vi", "en"})
        self.assertIn("2.00 GiB", text("ram_grid", "en", needed=2, available=0.5))

    def test_errors_follow_accept_language(self):
        body = {"n": 2, "index": 4}
        vi = self.client.post("/api/row", json=body, headers={"Accept-Language": "vi"})
        en = self.client.post("/api/row", json=body, headers={"Accept-Language": "en"})
        self.assertEqual(vi.json()["detail"], MESSAGES["row_out_of_range"]["vi"])
        self.assertEqual(en.json()["detail"], MESSAGES["row_out_of_range"]["en"])
        missing = self.client.get("/api/jobs/unknown", headers={"Accept-Language": "en"})
        self.assertEqual(missing.json()["detail"], MESSAGES["job_missing"]["en"])

    def test_health_reports_demo_settings(self):
        demo = self.client.get("/api/health").json()["demo"]
        self.assertEqual(set(demo), {"public", "soft_limit_unknowns", "max_seconds", "source_url"})

    def test_public_demo_caps_the_time_budget(self):
        old = server.MAX_SECONDS
        server.MAX_SECONDS = 20
        try:
            start = self.client.post("/api/solve", json={"problem": {"n": 3}, "methods": ["gs"], "time_budget": 3600})
            self.assertEqual(start.status_code, 202)
            jid = start.json()["id"]
            for _ in range(200):
                if self.client.get(f"/api/jobs/{jid}").json()["status"] == "done":
                    break
                time.sleep(.02)
            config = self.client.get(f"/api/jobs/{jid}/result").json()["config"]
            self.assertEqual(config["time_budget"], 20)
        finally:
            server.MAX_SECONDS = old


if __name__ == "__main__":
    unittest.main()
