from html.parser import HTMLParser
from pathlib import Path
import re

REPO_ROOT = Path(__file__).resolve().parent.parent
PAGE_PATH = REPO_ROOT / "tobins_cave" / "index.html"
CSS_PATH = REPO_ROOT / "tobins_cave" / "tc.css"

STEAM_STORE_URL = "https://store.steampowered.com/app/5863210/Tobins_Cave/"
STEAM_DEMO_URL = "https://store.steampowered.com/app/5872470/"


class HeroLinkParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_hero = False
        self.hero_depth = 0
        self.in_ctas = False
        self.ctas_depth = 0
        self.current_a = None
        self.hero_links = []
        self.hero_text_parts = []

    def handle_starttag(self, tag, attrs):
        attr_map = dict(attrs)
        classes = (attr_map.get("class") or "").split()
        if tag == "section" and "hero" in classes:
            self.in_hero = True
            self.hero_depth = 1
        elif self.in_hero:
            if tag not in {"img", "meta", "link", "br", "hr", "source"}:
                self.hero_depth += 1
            if "ctas" in classes:
                self.in_ctas = True
                self.ctas_depth = 1
            elif self.in_ctas and tag not in {"img", "meta", "link", "br", "hr", "source"}:
                self.ctas_depth += 1
            if tag == "a" and self.in_ctas:
                self.current_a = {
                    "href": attr_map.get("href", ""),
                    "classes": classes,
                    "text": [],
                }

    def handle_endtag(self, tag):
        if self.current_a is not None and tag == "a":
            self.current_a["text"] = " ".join("".join(self.current_a["text"]).split())
            self.hero_links.append(self.current_a)
            self.current_a = None
        if self.in_ctas:
            self.ctas_depth -= 1
            if self.ctas_depth <= 0:
                self.in_ctas = False
        if self.in_hero:
            self.hero_depth -= 1
            if self.hero_depth <= 0:
                self.in_hero = False

    def handle_data(self, data):
        if self.in_hero:
            self.hero_text_parts.append(data)
        if self.current_a is not None:
            self.current_a["text"].append(data)


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _parse_hero(html: str) -> HeroLinkParser:
    parser = HeroLinkParser()
    parser.feed(html)
    return parser


def test_hero_has_wishlist_and_demo_buttons():
    html = PAGE_PATH.read_text(encoding="utf-8")
    parsed = _parse_hero(html)

    wishlist = [a for a in parsed.hero_links if a["text"] == "Wishlist on Steam"]
    demo = [a for a in parsed.hero_links if a["text"] == "Play the free demo"]

    assert len(wishlist) == 1
    assert wishlist[0]["href"] == STEAM_STORE_URL
    assert wishlist[0]["classes"] == ["btn"]

    assert len(demo) == 1
    assert demo[0]["href"] == STEAM_DEMO_URL
    assert "btn" in demo[0]["classes"] and len(demo[0]["classes"]) > 1



def test_hero_surfaces_launch_facts():
    html = PAGE_PATH.read_text(encoding="utf-8")
    parsed = _parse_hero(html)
    hero_text = _norm(" ".join(parsed.hero_text_parts)).lower()

    for expected in (
        "january 7, 2027",
        "$8.88",
        "free 150m demo",
        "demo save carries over",
        "62 achievements",
    ):
        assert expected in hero_text


def test_no_trackers_or_ai_tool_names():
    combined = (
        PAGE_PATH.read_text(encoding="utf-8")
        + "\n"
        + CSS_PATH.read_text(encoding="utf-8")
    )
    for forbidden in ("Claude", "Gemini", "Antigravity", "Meshy", "Suno", "gtag", "googletagmanager", "plausible"):
        assert re.search(rf"\b{forbidden}\b", combined, re.I) is None
