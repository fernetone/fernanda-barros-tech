"""Validate the static SEO contract without accessing production or user data."""
import json
import re
import unittest
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

SITE = Path(__file__).resolve().parents[1] / "site"
ROOT = "https://fernandabarros.tech"
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.meta = {}
        self.canonicals = []
        self.links = []
        self.scripts = []
        self.h1 = 0
        self.title_count = 0
        self.title = ""
        self.in_title = False
        self.in_ld = False
        self.ld = ""
        self.lang = ""
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = a.get("lang")
        if tag == "title":
            self.title_count += 1
            self.in_title = True
        if tag == "h1":
            self.h1 += 1
        if tag == "meta":
            key = a.get("name") or a.get("property")
            if key:
                self.meta.setdefault(key, []).append(a.get("content"))
        if tag == "link" and a.get("rel") == "canonical":
            self.canonicals.append(a.get("href"))
        if tag == "a":
            self.links.append(a.get("href", ""))
        if tag == "script" and a.get("type") == "application/ld+json":
            self.in_ld = True
            self.ld = ""

    def handle_data(self, data):
        if self.in_ld:
            self.ld += data
        if self.in_title:
            self.title += data

    def handle_endtag(self, tag):
        if tag == "script" and self.in_ld:
            self.scripts.append(json.loads(self.ld))
            self.in_ld = False
        if tag == "title":
            self.in_title = False


def asset(path):
    if path == "/privacidade":
        return SITE / "privacidade.html"
    return SITE / path.lstrip("/") / "index.html" if path.endswith("/") else SITE / path.lstrip("/")


class SEOTest(unittest.TestCase):
    def test_sitemap_and_metadata(self):
        urls = [n.text for n in ET.parse(SITE / "sitemap.xml").findall("s:url/s:loc", NS)]
        self.assertEqual(len(urls), len(set(urls)))
        self.assertIn(ROOT + "/", urls)
        self.assertIn("Sitemap: " + ROOT + "/sitemap.xml", (SITE / "robots.txt").read_text())
        self.assertNotIn("Disallow: /\n", (SITE / "robots.txt").read_text())
        titles, descriptions = set(), set()
        for url in urls:
            with self.subTest(url=url):
                self.assertTrue(url.startswith(ROOT + "/"))
                source = asset(urlsplit(url).path).read_text()
                self.assertEqual(source.count('src="/analytics-consent.js?v=1"'), 1)
                self.assertNotIn("googletagmanager.com/gtm.js", source)
                self.assertNotIn("googletagmanager.com/gtag/js", source)
                page = Page(source)
                self.assertEqual(page.lang, "pt-BR")
                self.assertEqual(page.title_count, 1)
                self.assertNotIn(page.title, titles)
                titles.add(page.title)
                self.assertEqual(page.canonicals, [url])
                self.assertEqual(page.meta["og:url"], [url])
                self.assertEqual(page.meta["robots"], ["index, follow"])
                self.assertEqual(len(page.meta["description"]), 1)
                self.assertNotIn(page.meta["description"][0], descriptions)
                descriptions.add(page.meta["description"][0])
                self.assertEqual(page.meta["og:image"], [ROOT + "/assets/og-image.jpg"])
                self.assertTrue((SITE / "assets/og-image.jpg").is_file())
                if url != ROOT + "/":
                    self.assertEqual(page.h1, 1)
                if "/servicos/" in url:
                    for link in page.links:
                        if link.startswith("/") and "#" not in link:
                            self.assertTrue(asset(link).is_file(), link)
                    self.assertTrue(page.scripts)

    def test_catalog_links_all_16_services(self):
        hub = Page((SITE / "servicos/index.html").read_text())
        service_urls = {link for link in hub.links if link.startswith("/servicos/") and link != "/servicos/"}
        self.assertEqual(len(service_urls), 16)
        home = Page((SITE / "index.html").read_text())
        self.assertIn("/servicos/", home.links)
        self.assertIn("/termos-de-uso/", home.links)
        self.assertIn("/privacidade.html", home.links)


if __name__ == "__main__":
    unittest.main()
