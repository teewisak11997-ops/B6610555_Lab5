import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "index.html"


class IndexParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.stylesheets: list[str] = []
        self.scripts: list[str] = []
        self.button_ids: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        data = dict(attrs)
        if tag == "link" and data.get("rel") == "stylesheet" and data.get("href"):
            self.stylesheets.append(data["href"])
        if tag == "script" and data.get("src"):
            self.scripts.append(data["src"])
        if tag == "button" and data.get("id"):
            self.button_ids.add(data["id"])


def parse_index() -> IndexParser:
    parser = IndexParser()
    parser.feed(INDEX.read_text(encoding="utf-8"))
    return parser


class StaticSiteTests(unittest.TestCase):
    def test_root_entry_point_uses_relative_assets(self) -> None:
        parser = parse_index()
        self.assertIn("styles.css", parser.stylesheets)
        self.assertIn("app.js", parser.scripts)
        self.assertIn("browser_solver.js", parser.scripts)
        self.assertFalse([href for href in parser.stylesheets if href.startswith("/")])
        self.assertFalse([src for src in parser.scripts if src.startswith("/")])

    def test_root_entry_point_has_preset_and_csv_controls(self) -> None:
        ids = parse_index().button_ids
        for button_id in ("btnPresetSaturation", "btnPresetTriode", "btnExportCsv"):
            self.assertIn(button_id, ids)


if __name__ == "__main__":
    unittest.main()
