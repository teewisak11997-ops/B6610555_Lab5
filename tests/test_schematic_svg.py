import re
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "index.html").read_text(encoding="utf-8")


def schematic_svg() -> str:
    match = re.search(r'<svg class="schematic".*?</svg>', HTML, re.DOTALL)
    if not match:
        raise AssertionError("schematic SVG is missing")
    return match.group(0)


class SchematicSvgTests(unittest.TestCase):
    def setUp(self) -> None:
        self.svg = schematic_svg()
        self.root = ET.fromstring(self.svg)

    def by_id(self, element_id: str):
        for element in self.root.iter():
            if element.attrib.get("id") == element_id:
                return element
        raise AssertionError(f"missing SVG id: {element_id}")

    def text(self) -> str:
        return " ".join("".join(element.itertext()) for element in self.root.iter() if element.tag.endswith("text"))

    def test_required_live_ids_are_preserved(self) -> None:
        required = {
            "svgVdd", "svgRd", "svgRs", "svgId", "svgVgs", "svgVds",
            "svgVd", "svgVs", "svgQ_id", "svgQ_vgs", "svgQ_vds", "svgQ_region",
        }
        actual = {element.attrib["id"] for element in self.root.iter() if element.attrib.get("id")}
        self.assertEqual(required, required & actual)

    def test_uses_dark_slate_stroke_and_light_background(self) -> None:
        self.assertIn("#2c4c5e", self.svg)
        self.assertTrue(any("svg-bg" in element.attrib.get("class", "") for element in self.root.iter()))

    def test_has_three_rectangular_resistor_blocks(self) -> None:
        resistors = [
            element for element in self.root.iter()
            if element.tag.endswith("rect") and "resistor" in element.attrib.get("class", "")
        ]
        self.assertGreaterEqual(len(resistors), 3)

    def test_has_ground_symbols_inside_viewbox(self) -> None:
        bars = [
            element for element in self.root.iter()
            if element.tag.endswith("line") and "gnd" in element.attrib.get("class", "")
        ]
        self.assertGreaterEqual(len(bars), 6)
        self.assertLessEqual(max(float(element.attrib["y1"]) for element in bars), 422)

    def test_uses_utf8_symbols_without_question_placeholders(self) -> None:
        self.assertIn("Ω", self.text())
        self.assertIn("≈", self.text())
        self.assertNotIn("?", self.text())

    def test_has_q1_n_jfet_label(self) -> None:
        self.assertIn("Q1", self.text())
        self.assertIn("N-JFET", self.text())

    def test_current_label_is_well_right_of_drain(self) -> None:
        element = self.by_id("svgId")
        self.assertGreaterEqual(int(element.attrib["x"]), 620)
        self.assertLessEqual(int(element.attrib["y"]), 195)


if __name__ == "__main__":
    unittest.main()
