"""photosource: offline, no network. The Census geocoder, Wikimedia, NAIP and an og:image page are mocked.
    python3 -m unittest tests.test_photosource      (from the realestate folder)
    python3 tests/test_photosource.py
"""
import json, os, pathlib, sys, tempfile, unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import photosource as ps  # noqa: E402

ADDR = "117 Ridge Rd, Rumson, NJ 07760"

CENSUS = {"result": {"addressMatches": [{"matchedAddress": "117 RIDGE RD, RUMSON, NJ, 07760",
                                          "coordinates": {"x": -74.016773737649, "y": 40.361721474593}}]}}
COMMONS = {"query": {"geosearch": [{"title": "File:Rumson Road.jpg", "dist": 412.3}]}}
NAIP_JSON = {"href": "https://imagery.nationalmap.gov/arcgis/rest/directories/x.jpg", "width": 1024}

PAGE = """<html><head>
<meta property="og:image" content="https://cdn.example.com/hero.jpg">
<meta name="twitter:image" content="/rel/two.jpg">
<script type="application/ld+json">{"@type":"RealEstateListing","image":["https://cdn.example.com/a.jpg",
 {"url":"https://cdn.example.com/b.jpg"}],"photo":{"contentUrl":"https://cdn.example.com/c.jpg"}}</script>
</head><body>x</body></html>"""


def fake_http(table):
    """table: list of (substring, status, body-bytes). First match wins. Records every URL."""
    calls = []

    def get(url, timeout=20):
        calls.append(url)
        for sub, st, body in table:
            if sub in url:
                return st, {}, body if isinstance(body, bytes) else json.dumps(body).encode()
        return 404, {}, b""
    get.calls = calls
    return get


class Base(unittest.TestCase):
    def setUp(self):
        ps._robots_cache.clear()
        ps._last_hit.clear()
        ps.NETWORK_CALLS = 0
        self.sleep = mock.patch.object(ps.time, "sleep", lambda s: None)
        self.sleep.start()
        self.addCleanup(self.sleep.stop)
        self.noenv = mock.patch.dict(os.environ, {}, clear=False)
        self.noenv.start()
        self.addCleanup(self.noenv.stop)
        os.environ.pop("MAPILLARY_TOKEN", None)
        os.environ.pop("GOOGLE_MAPS_API_KEY", None)
        # never touch the real Keychain in tests
        kc = mock.patch.object(ps, "get_key", lambda *a, **k: "")
        kc.start()
        self.addCleanup(kc.stop)


class Offline(Base):
    def test_offline_makes_zero_network_calls(self):
        boom = mock.Mock(side_effect=AssertionError("network used offline"))
        with mock.patch.object(ps, "http_get", boom), mock.patch("urllib.request.urlopen", boom):
            res = ps.build(ADDR, True, mock.Mock(probe_portals=True, page=["https://x.example/p"]))
        self.assertEqual(boom.call_count, 0)
        self.assertEqual(res["network_calls"], 0)
        self.assertTrue(res["offline"])

    def test_every_source_has_the_required_fields(self):
        res = ps.build(ADDR, True, mock.Mock(probe_portals=False, page=None))
        ids = {s["id"] for s in res["sources"]}
        for want in ("agent", "brokerage", "zillow", "redfin", "realtor", "homes", "trulia", "mls-monmouth",
                     "google-sv", "google-sat", "mapillary", "naip", "earthexplorer", "esri-osm", "commons",
                     "county-tax", "county-gis", "muni-assessor", "web-image-search"):
            self.assertIn(want, ids)
        for s in res["sources"]:
            for f in ("name", "url", "how", "quality", "use", "check"):
                self.assertTrue(s.get(f), f"{s['id']} missing {f}")
            self.assertIn(s["how"], (ps.FETCHED, ps.NEEDS_KEY, ps.MANUAL, ps.BLOCKED, ps.SKIPPED, ps.FAILED))
            self.assertEqual(s["images"], [])
        self.assertEqual([s["rank"] for s in res["sources"]], sorted(s["rank"] for s in res["sources"]))
        self.assertEqual(res["sources"][0]["id"], "agent")     # best source first

    def test_keyed_sources_say_which_key_and_where(self):
        res = ps.build(ADDR, True, mock.Mock(probe_portals=False, page=None))
        by = {s["id"]: s for s in res["sources"]}
        self.assertEqual(by["google-sv"]["how"], ps.NEEDS_KEY)
        self.assertEqual(by["google-sv"]["key_env"], "GOOGLE_MAPS_API_KEY")
        self.assertIn("console.cloud.google.com", by["google-sv"]["key_help"])
        self.assertEqual(by["mapillary"]["key_env"], "MAPILLARY_TOKEN")
        self.assertIn("mapillary.com/dashboard", by["mapillary"]["key_help"])
        self.assertIn("MAPILLARY_TOKEN", by["mapillary"]["status"])
        self.assertIn("YOUR_", by["google-sv"]["url"])           # placeholder, never a real key

    def test_use_rules_are_stated(self):
        res = ps.build(ADDR, True, mock.Mock(probe_portals=False, page=None))
        by = {s["id"]: s for s in res["sources"]}
        self.assertIn("listing agent's permission", by["zillow"]["use"] + by["brokerage"]["use"])
        self.assertIn("outreach", by["brokerage"]["use"])
        self.assertIn("public domain", by["naip"]["use"].lower())
        self.assertIn("forbids saving", by["google-sv"]["use"].replace("ToS forbids saving/reusing", "forbids saving"))
        self.assertIn("CC BY-SA", by["mapillary"]["use"])

    def test_cli_json_and_out(self):
        with tempfile.TemporaryDirectory() as td, mock.patch("builtins.print") as pr:
            rc = ps.main([ADDR, "--offline", "--json", "--out", td])
            self.assertEqual(rc, 0)
            data = json.loads((pathlib.Path(td) / "sources.json").read_text())
            self.assertTrue(data["offline"])
            self.assertGreaterEqual(len(data["sources"]), 19)
            printed = json.loads(pr.call_args[0][0])
            self.assertEqual(printed["address"]["zip"], "07760")

    def test_table_renders(self):
        res = ps.build(ADDR, True, mock.Mock(probe_portals=False, page=None))
        txt = ps.render(res)
        self.assertIn("OFFLINE", txt)
        self.assertIn("ALLOWED:", txt)
        self.assertNotIn("key=AIza", txt)


class Parsing(Base):
    def test_parse_address(self):
        a = ps.parse_address(ADDR)
        self.assertEqual((a["street"], a["city"], a["state"], a["zip"]), ("117 Ridge Rd", "Rumson", "NJ", "07760"))

    def test_extract_images_og_twitter_jsonld(self):
        imgs = ps.extract_images(PAGE, "https://site.example/listing/1")
        self.assertEqual(imgs[0], "https://cdn.example.com/hero.jpg")
        self.assertIn("https://site.example/rel/two.jpg", imgs)
        for u in ("a", "b", "c"):
            self.assertIn(f"https://cdn.example.com/{u}.jpg", imgs)
        self.assertEqual(len(imgs), len(set(imgs)))

    def test_robots_wildcards_and_longest_match(self):
        r = ps.Robots("User-agent: *\nDisallow: /homes/\nAllow: /homes/for_sale/$\nDisallow: /*?secret=\n")
        self.assertTrue(r.allowed("/homes/for_sale/"))
        self.assertFalse(r.allowed("/homes/for_sale/x"))
        self.assertFalse(r.allowed("/a/b?secret=1"))
        self.assertTrue(r.allowed("/other"))
        self.assertFalse(ps.Robots("User-agent: *\nDisallow: /\n").allowed("/anything"))
        self.assertTrue(ps.Robots("").allowed("/x"))
        # a group naming us beats '*'
        self.assertTrue(ps.Robots("User-agent: *\nDisallow: /\nUser-agent: photosource\nAllow: /\n").allowed("/x"))


class Live(Base):
    """Mocked network: Census geocoder, Wikimedia, NAIP, a portal page."""
    args = mock.Mock(probe_portals=False, page=None)

    def test_geocode_parses_census(self):
        with mock.patch.object(ps, "http_get", fake_http([("onelineaddress", 200, CENSUS)])):
            g = ps.geocode(ADDR)
        self.assertAlmostEqual(g["lat"], 40.3617, places=3)
        self.assertAlmostEqual(g["lon"], -74.0168, places=3)

    def test_geocode_no_match_and_error(self):
        with mock.patch.object(ps, "http_get", fake_http([("onelineaddress", 200, {"result": {"addressMatches": []}})])):
            self.assertIn("no address match", ps.geocode(ADDR)["error"])
        with mock.patch.object(ps, "http_get", fake_http([("onelineaddress", 500, b"")])):
            self.assertEqual(ps.geocode(ADDR)["error"], "HTTP 500")

    def test_full_run_free_sources(self):
        net = fake_http([("onelineaddress", 200, CENSUS), ("action=query", 200, COMMONS),
                         ("exportImage", 200, NAIP_JSON)])
        with mock.patch.object(ps, "http_get", net):
            res = ps.build(ADDR, False, self.args)
        by = {s["id"]: s for s in res["sources"]}
        self.assertEqual(by["naip"]["how"], ps.FETCHED)
        self.assertEqual(len(by["naip"]["images"]), 2)
        self.assertIn("f=image", by["naip"]["images"][0]["url"])
        self.assertIn("bboxSR=4326", by["naip"]["images"][0]["url"])
        self.assertEqual(by["commons"]["how"], ps.FETCHED)
        self.assertIn("File:Rumson_Road.jpg", by["commons"]["images"][0]["url"])
        self.assertIn("gscoord=40.361721|-74.016774", by["commons"]["url"])
        self.assertEqual(by["mapillary"]["how"], ps.NEEDS_KEY)
        self.assertIn("MAPILLARY_TOKEN", by["mapillary"]["status"])
        self.assertIn("GOOGLE_MAPS_API_KEY", by["google-sv"]["status"])
        # nothing but the three free APIs was called (no portals, no Google, no Mapillary)
        hosts = {u.split("/")[2] for u in net.calls}
        self.assertEqual(hosts, {"geocoding.geo.census.gov", "commons.wikimedia.org", "imagery.nationalmap.gov"})

    def test_mapillary_runs_only_with_a_key_and_never_stores_it(self):
        mapi = {"data": [{"id": "1", "thumb_2048_url": "https://scontent.example/1.jpg", "captured_at": 1}]}
        net = fake_http([("onelineaddress", 200, CENSUS), ("action=query", 200, COMMONS),
                         ("exportImage", 200, NAIP_JSON), ("graph.mapillary.com", 200, mapi)])
        with mock.patch.object(ps, "http_get", net), \
                mock.patch.object(ps, "get_key", lambda n, *a: "SECRETTOKEN" if n == "MAPILLARY_TOKEN" else ""):
            res = ps.build(ADDR, False, self.args)
        by = {s["id"]: s for s in res["sources"]}
        self.assertEqual(by["mapillary"]["how"], ps.FETCHED)
        self.assertEqual(by["mapillary"]["images"][0]["url"], "https://scontent.example/1.jpg")
        self.assertNotIn("SECRETTOKEN", json.dumps(res))
        self.assertTrue(any("access_token=SECRETTOKEN" in u for u in net.calls))   # used in the request only

    def test_google_is_never_called_even_with_a_key(self):
        net = fake_http([("onelineaddress", 200, CENSUS), ("action=query", 200, COMMONS), ("exportImage", 200, NAIP_JSON)])
        with mock.patch.object(ps, "http_get", net), mock.patch.object(ps, "get_key", lambda n, *a: "K" if n == "GOOGLE_MAPS_API_KEY" else ""):
            res = ps.build(ADDR, False, self.args)
        self.assertFalse(any("googleapis.com" in u for u in net.calls))
        self.assertNotIn('"K"', json.dumps(res))

    def test_geocode_failure_skips_dependent_sources(self):
        with mock.patch.object(ps, "http_get", fake_http([("onelineaddress", 500, b"")])):
            res = ps.build(ADDR, False, self.args)
        by = {s["id"]: s for s in res["sources"]}
        self.assertIn("no coordinates", by["naip"]["status"])
        self.assertEqual(by["naip"]["images"], [])


class Pages(Base):
    def run_probe(self, table, url="https://www.example-broker.com/listing/117"):
        src = {"how": ps.MANUAL, "images": []}
        net = fake_http(table)
        with mock.patch.object(ps, "http_get", net):
            ps.probe_page(src, url)
        return src, net

    def test_og_image_page_is_read(self):
        src, net = self.run_probe([("robots.txt", 200, b"User-agent: *\nAllow: /\n"), ("/listing/117", 200, PAGE.encode())])
        self.assertEqual(src["how"], ps.FETCHED)
        self.assertEqual(src["images"][0]["url"], "https://cdn.example.com/hero.jpg")
        self.assertEqual(len(net.calls), 2)          # robots.txt + the page, once

    def test_robots_disallow_means_no_page_fetch(self):
        src, net = self.run_probe([("robots.txt", 200, b"User-agent: *\nDisallow: /listing/\n")])
        self.assertEqual(src["how"], ps.MANUAL)
        self.assertIn("robots.txt disallows", src["status"])
        self.assertIn("signed-in Chrome", src["status"])
        self.assertEqual(len(net.calls), 1)

    def test_403_is_blocked_not_retried(self):
        src, net = self.run_probe([("robots.txt", 404, b""), ("/listing/117", 403, b"<html>Access Denied</html>")])
        self.assertEqual(src["how"], ps.BLOCKED)
        self.assertIn("signed-in Chrome", src["status"])
        self.assertEqual(len([u for u in net.calls if "/listing/117" in u]), 1)

    def test_captcha_page_with_200_is_blocked(self):
        src, _ = self.run_probe([("robots.txt", 404, b""), ("/listing/117", 200, b"<html>Pardon Our Interruption ... captcha</html>")])
        self.assertEqual(src["how"], ps.BLOCKED)

    def test_robots_403_bot_wall_is_not_treated_as_allowed(self):
        src, net = self.run_probe([("robots.txt", 403, b"Access Denied")])
        self.assertEqual(src["how"], ps.MANUAL)
        self.assertEqual(len(net.calls), 1)          # only robots.txt asked

    def test_legal_notice_in_robots_is_honoured_even_if_paths_allowed(self):
        txt = b"# LEGAL NOTICE: Per ToS, scraping data from this website is unauthorized without permission\nUser-agent: *\nAllow: /\n"
        src, net = self.run_probe([("robots.txt", 200, txt)])
        self.assertEqual(src["how"], ps.MANUAL)
        self.assertIn("legal notice", src["status"])
        self.assertEqual(len(net.calls), 1)

    def test_rate_limit_sleeps_between_same_host_requests(self):
        slept = []
        ps._last_hit.clear()
        with mock.patch.object(ps.time, "sleep", lambda s: slept.append(s)), \
                mock.patch.object(ps.time, "monotonic", lambda: 100.0), \
                mock.patch("urllib.request.urlopen", side_effect=OSError("offline test")):
            ps.http_get("https://a.example/x")
            ps.http_get("https://a.example/y")
            ps.http_get("https://b.example/z")
        self.assertEqual(len(slept), 1)
        self.assertAlmostEqual(slept[0], ps.MIN_INTERVAL)

    def test_user_agent_is_clear(self):
        self.assertIn("photosource", ps.USER_AGENT)
        self.assertIn("contact", ps.USER_AGENT)


if __name__ == "__main__":
    unittest.main()
