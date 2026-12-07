"""The fresh demo seed uses only real, attributed menu photos and keeps the image mapping in step."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STATIC = ROOT / "backend/app/static"
SEED = (ROOT / "database/baseline/seed_demo.sql").read_text(encoding="utf-8")
PLAN = json.loads((ROOT / "database/baseline/menu_image_mapping.json").read_text(encoding="utf-8"))
CREDITS = json.loads((STATIC / "uploads/menu/gaziantep/credits.json").read_text(encoding="utf-8"))
ROW = re.compile(r"\(\d+,'([^']+)','((?:[^']|'')+)','([^']+)',[\d.]+,(?:(?:TRUE|FALSE),)?('[^']*'|NULL)\)")


def seed_items():
    return {code: (name, category, None if path == "NULL" else path.strip("'")) for code, name, category, path in ROW.findall(SEED)}


class SeedMenuPhotos(unittest.TestCase):
    def test_no_stylised_hash_named_images_remain(self):
        self.assertNotRegex(SEED, r"uploads/menu/[0-9a-f]{32}\.png")
        for name in ("8d07aab2f1924ddb92d25b2c57bae9c3", "46d01cceca59422384f3a6e02f9cbb9b"):
            self.assertFalse((STATIC / f"uploads/menu/{name}.png").exists())

    def test_every_seed_photo_is_a_credited_file_in_use(self):
        credited = {entry["file"]: entry for entry in CREDITS}
        for code, (_, _, path) in seed_items().items():
            if path is None:
                continue
            with self.subTest(code=code):
                self.assertTrue((STATIC / path).is_file())
                self.assertIn(path, credited)
                self.assertTrue(credited[path]["in_use"])

    def test_unsuitable_photos_are_kept_but_not_linked(self):
        unused = {entry["file"] for entry in CREDITS if not entry["in_use"]}
        self.assertEqual({Path(p).stem for p in unused}, {"dolma", "salgam", "fries", "cola", "mineral", "gazoz"})
        for path in unused:
            self.assertTrue((STATIC / path).is_file())
            self.assertNotIn(path, SEED)

    def test_mapping_matches_the_seed(self):
        items = seed_items()
        self.assertEqual(len(items), 29)
        self.assertEqual({c: p for c, (_, _, p) in items.items() if p}, PLAN["approved_mapping"])
        self.assertEqual(sorted(c for c, (_, _, p) in items.items() if p is None), sorted(PLAN["placeholder_codes"]))
        self.assertIsNone(items["MAIN-01"][2])  # Adana Kebab: no real photo yet

    def test_gaziantep_items_use_existing_categories_and_codes(self):
        items = seed_items()
        self.assertEqual({category for _, category, _ in items.values()},
                         {"Soups", "Salads", "Grills", "Pide", "Desserts", "Drinks", "Starters"})
        for code, category in {"SOUP-02": "Soups", "SOUP-04": "Soups", "SPECIAL-04": "Starters", "MAIN-07": "Grills",
                               "DESSERT-04": "Desserts", "DRINK-10": "Drinks"}.items():
            self.assertEqual(items[code][1], category)


if __name__ == "__main__":
    unittest.main()
