import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
README = (ROOT / "README.md").read_text(encoding="utf-8")


class ReadmeTests(unittest.TestCase):
    def test_exact_project_title(self) -> None:
        self.assertIn("# Lab 05 - N-Channel JFET Self-Bias Virtual Lab", README)

    def test_group_member_placeholders_are_preserved(self) -> None:
        self.assertIn("[ใส่ชื่อ-นามสกุล สมาชิกคนที่ 1] ([ใส่รหัสนักศึกษา])", README)
        self.assertIn("[ใส่ชื่อ-นามสกุล สมาชิกคนที่ 2 ถ้ามี] ([ใส่รหัสนักศึกษา])", README)

    def test_repo_and_live_demo_placeholders_are_preserved(self) -> None:
        self.assertIn("https://[ใส่-GitHub-Username].github.io/[ใส่ชื่อ-Repo]/", README)
        self.assertIn(
            "[ใส่ลิงก์ GitHub Repository ของคุณ เช่น https://github.com/username/jfet-virtual-lab.git]",
            README,
        )

    def test_required_equation_and_feature_sections_exist(self) -> None:
        required = [
            "Shockley",
            "V_GS = -I_D * R_S",
            "V_DS = V_DD - I_D * (R_D + R_S)",
            "Saturation",
            "Triode",
            "Cut-off",
            "Preset 1: Saturation Region",
            "Preset 2: Triode Region",
            "CSV",
            "GitHub Pages",
            "Technologies",
            "How to use",
        ]
        for term in required:
            self.assertIn(term, README)


if __name__ == "__main__":
    unittest.main()
