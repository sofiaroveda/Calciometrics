"""Each page asks for all its scripts and data at once, so nothing waits in a queue."""

import re
from pathlib import Path

import pytest

SITE = Path(__file__).resolve().parent.parent / "site"
PAGES = sorted(SITE.glob("*.html"))


def imported(script: str, seen: set[str]) -> set[str]:
    """Every file a script loads straight away, including the ones those files load."""
    if script not in seen:
        seen.add(script)
        code = (SITE / "js" / script).read_text()
        for other in re.findall(r'^(?:import|export)[^;]*?from "\./([^"]+)"', code, re.M):
            imported(other, seen)
    return seen


@pytest.mark.parametrize("page", PAGES, ids=lambda p: p.name)
def test_page_preloads_exactly_what_it_uses(page):
    html = page.read_text()
    main = re.findall(r'<script type="module" src="js/([^"]+)"', html)
    needed = set().union(*(imported(m, set()) for m in main))
    assert set(re.findall(r'rel="modulepreload" href="js/([^"]+)"', html)) == needed

    data = {d for m in main for d in re.findall(r'loadData\("(\w+)"\)', (SITE / "js" / m).read_text())}
    if page.name == "table.html":
        data.discard("matches")  # only loaded when "What if?" is opened
    assert set(re.findall(r'href="data/(\w+)\.json" as="fetch"', html)) == data


def test_big_libraries_are_never_loaded_up_front():
    for script in (SITE / "js").glob("*.js"):
        assert not re.search(r'^import[^;]*from "https:', script.read_text(), re.M), script.name


@pytest.mark.parametrize("page", PAGES, ids=lambda p: p.name)
def test_page_never_waits_for_the_fonts_server(page):
    html = re.sub(r"<noscript>.*?</noscript>", "", page.read_text(), flags=re.S)
    for link in re.findall(r"<link[^>]*fonts\.googleapis\.com/css2[^>]*>", html):
        assert 'media="print"' in link and "onload=" in link
