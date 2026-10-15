import tempfile
import unittest
from io import BytesIO
from pathlib import Path

from PIL import Image
from werkzeug.datastructures import FileStorage

from backend.app.menu_images import InvalidMenuImage, managed_image_file, store_menu_image, unlink_menu_image


def png_bytes(size=(40, 24)):
    stream = BytesIO()
    Image.new("RGB", size, (10, 129, 150)).save(stream, format="PNG")
    return stream.getvalue()


def image_bytes(image_format, size=(40, 24)):
    stream = BytesIO()
    Image.new("RGB", size, (10, 129, 150)).save(stream, format=image_format)
    return stream.getvalue()


class MenuImageStorageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_decodes_actual_format_and_uses_server_filename(self):
        upload = FileStorage(stream=BytesIO(png_bytes()), filename="dish.jpg", content_type="image/jpeg")
        relative = store_menu_image(upload, self.directory)
        self.assertRegex(relative, r"^uploads/menu/[0-9a-f]{32}\.png$")
        path = managed_image_file(relative, self.directory)
        self.assertTrue(path.is_file())
        with Image.open(path) as image:
            self.assertEqual(image.format, "PNG")
            self.assertEqual(image.size, (40, 24))

    def test_accepts_and_reencodes_jpeg_and_webp_by_actual_content(self):
        for image_format, extension in (("JPEG", ".jpg"), ("WEBP", ".webp")):
            with self.subTest(image_format=image_format):
                upload = FileStorage(stream=BytesIO(image_bytes(image_format)), filename="dish.png",
                                     content_type="image/png")
                relative = store_menu_image(upload, self.directory)
                self.assertRegex(relative, rf"^uploads/menu/[0-9a-f]{{32}}{extension}$")
                with Image.open(managed_image_file(relative, self.directory)) as result:
                    self.assertEqual(result.format, image_format)

    def test_rejects_unrecognized_or_spoofed_content(self):
        upload = FileStorage(stream=BytesIO(b"not an image"), filename="dish.png", content_type="image/png")
        with self.assertRaises(InvalidMenuImage):
            store_menu_image(upload, self.directory)
        self.assertEqual(list(self.directory.iterdir()), [])

    def test_rejects_content_over_configured_size(self):
        upload = FileStorage(stream=BytesIO(png_bytes()), filename="dish.png", content_type="image/png")
        with self.assertRaises(InvalidMenuImage):
            store_menu_image(upload, self.directory, max_bytes=8)
        self.assertEqual(list(self.directory.iterdir()), [])

    def test_rejects_image_over_pixel_limit_even_when_file_is_small(self):
        upload = FileStorage(stream=BytesIO(image_bytes("PNG", (4480, 4480))),
                             filename="large.png", content_type="image/png")
        self.assertLess(len(upload.stream.getvalue()), 1024 * 1024)
        with self.assertRaises(InvalidMenuImage):
            store_menu_image(upload, self.directory)
        self.assertEqual(list(self.directory.iterdir()), [])

    def test_rejects_unsafe_paths_and_only_unlinks_managed_files(self):
        outside = self.directory / "outside.png"
        outside.write_bytes(b"keep")
        self.assertIsNone(managed_image_file("uploads/menu/../../outside.png", self.directory))
        self.assertFalse(unlink_menu_image("uploads/menu/../../outside.png", self.directory))
        self.assertTrue(outside.exists())

    def test_unlink_removes_only_generated_image_path(self):
        relative = store_menu_image(FileStorage(stream=BytesIO(png_bytes())), self.directory)
        path = managed_image_file(relative, self.directory)
        self.assertTrue(unlink_menu_image(relative, self.directory))
        self.assertFalse(path.exists())


if __name__ == "__main__":
    unittest.main()
