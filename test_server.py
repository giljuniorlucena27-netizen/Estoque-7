"""Run from app/sync with: python3 -m unittest -v test_server.py"""
import concurrent.futures
import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from server import Handler, ThreadingHTTPServer, init


def fixture(**extras):
    return {"schema":1, "products":[], "clients":[], "sales":[], "entries":[], "movements":[],
            "imports":[], "legacyEntries":[], "financeCatalog":[], "catalog":{"brands":[], "models":[]}, **extras}


class SyncTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.db = Path(self.temp.name) / "state.sqlite3"
        init(self.server.db)
        self.server.token = "test-fixture-only-" + "x" * 32
        self.server.origin = ""
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.temp.cleanup()

    def request(self, method="GET", path="/api/state", body=None, token=True, origin=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        headers = {}
        if token:
            headers["Authorization"] = "Bearer " + self.server.token
        if origin:
            headers["Origin"] = origin
        if body is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(body)
        conn.request(method, path, body=body, headers=headers)
        r = conn.getresponse()
        payload = json.loads(r.read())
        status = r.status
        self.assertNotIn("Access-Control-Allow-Origin", r.headers)
        self.assertEqual(r.headers["Cache-Control"], "no-store")
        conn.close()
        return status, payload

    def test_auth_and_origin(self):
        self.assertEqual(self.request(token=False)[0], 401)
        self.assertEqual(self.request("PUT", body={"revision": 0, "data": {}}, origin="https://evil.invalid")[0], 403)

    def test_read_write_conflict(self):
        self.assertEqual(self.request(), (200, {"revision": 0, "data": None}))
        self.assertEqual(self.request("PUT", body={"revision": 0, "data": fixture()}), (200, {"revision": 1, "data": fixture()}))
        self.assertEqual(self.request("PUT", body={"revision": 0, "data": fixture(schema=1)}), (409, {"error": "revision_conflict", "revision": 1}))
        self.assertEqual(self.request(), (200, {"revision": 1, "data": fixture()}))

    def test_concurrent_writes(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda i: self.request("PUT", body={"revision": 0, "data": fixture(number=i)})[0], range(4)))
        self.assertEqual(sorted(results), [200, 409, 409, 409])
        self.assertEqual(self.request()[1]["revision"], 1)

    def test_invalid_request_and_private_files(self):
        for invalid in [{"data": {}}, {"revision": -1, "data": {}}, {"revision": True, "data": {}}, {"revision": 0, "data": []}, {"revision": 0, "data": {}},
                        {"revision": 0, "data": fixture(schema=2)}]:
            self.assertEqual(self.request("PUT", body=invalid)[0], 400)
        self.assertEqual(self.request(path="/sync/server.py")[0], 404)
        self.assertEqual(self.request(path="/../sync/server.py")[0], 404)
        self.assertEqual(self.request("OPTIONS")[0], 405)


if __name__ == "__main__":
    unittest.main()
