"""Validate the generated search, links, recommendations and social cards before upload."""
import json
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from lxml import html
from PIL import Image

root = Path("_site")
index = root / "assets/js/search-data.json"
docs = json.loads(index.read_text())["docs"]
paths = {doc["url"] for doc in docs}
assert len(paths) == len(docs) and "/" in paths
edges = {}
ids = {}
fragments = []
recommendations = 0
for url in paths:
    target = root / url.lstrip("/")
    page = Path(str(target) + ".html") if Path(str(target) + ".html").is_file() else target / "index.html"
    tree = html.fromstring(page.read_text(encoding="utf-8"))
    ids[url] = set(tree.xpath("//*[@id]/@id"))
    edges[url] = set()
    for href in tree.xpath("//a/@href"):
        dest = urlsplit(urljoin("https://www.okbayat.com" + url, href))
        if dest.hostname not in ("www.okbayat.com", "okbayat.com"):
            continue
        path = dest.path.rstrip("/") or "/"
        if path in paths:
            edges[url].add(path)
            if dest.fragment:
                fragments.append((url, path, unquote(dest.fragment)))
    related = tree.xpath('//aside[@class="related-writing"]//a[@class="publication-title"]/@href')
    if related:
        recommendations += 1
        assert len(set(related)) == len(related) <= 3 and url not in related, url
    if url == "/writing/essays/k2-llm-judge-en":
        assert related, "Missing related writing for the LLM Judge essay"
    if url.endswith("/1st-leadership-invitation"):
        text = tree.xpath("//main")[0].text_content()
        assert "۹ یکشنبه" in text and "۱۵۰" not in text
    if url in ("/about/cv", "/about/resume"):
        body = tree.xpath("//main")[0].text_content()
        assert "B2-C1" in body and "second year" in body and "Photora" not in body
        assert not tree.xpath('//main//table[contains(.,"CTO")]')
    if url == "/writing/explore":
        assert not tree.xpath('//*[@data-date="0000-00-00"]')
    image = urlsplit(tree.xpath('//meta[@property="og:image"]/@content')[0])
    if image.path.startswith("/assets/share/"):
        with Image.open(root / unquote(image.path).lstrip("/")) as preview:
            assert preview.size == (1200, 630), url
    assert not tree.xpath('//script[contains(@src,"lunr.")]')

broken = [(u, p, key) for u, p, key in fragments if key not in ids[p]]
assert not broken, broken[:10]
seen = set()
todo = {"/"}
while todo:
    item = todo.pop()
    seen.add(item)
    todo.update(edges[item] - seen)
assert not paths - seen, sorted(paths - seen)
assert recommendations > 0
print(f"{len(seen)} reachable pages, {len(fragments)} fragment links, "
      f"{recommendations} pages with related writing, {index.stat().st_size} index bytes")
