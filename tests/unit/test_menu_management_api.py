import json
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from time import time
from unittest.mock import patch

from PIL import Image
from pymysql.err import OperationalError

from backend.app import create_app


class IsolatedMenuStore:
    """Small in-memory MySQL-shaped test double; never opens the configured database."""
    def __init__(self, role="ADMIN"):
        self.role = role
        self.has_image_column = True
        self.items = {
            1: {"menu_item_id": 1, "item_code": "SOUP", "item_name": "Mercimek",
                "description": None, "category": "Çorbalar", "image_path": None,
                "current_price": "85.00", "is_available": 1},
        }
        self.next_id = 2
        self.fail_image_update = False
        self.fail_menu_insert = False
        self.fail_commit = False
        self.image_update_attempts = 0

    def connect(self):
        return IsolatedConnection(self)


class IsolatedConnection:
    def __init__(self, store):
        self.store = store
        self.lastrowid = None
    def cursor(self): return IsolatedCursor(self)
    def begin(self):
        self.snapshot = (dict((key, dict(row)) for key, row in self.store.items.items()), self.store.next_id)
    def commit(self):
        if self.store.fail_commit:
            raise RuntimeError("isolated commit failure")
        self.snapshot = None
    def rollback(self):
        if self.snapshot is not None:
            self.store.items, self.store.next_id = self.snapshot
            self.snapshot = None
    def close(self): pass


class IsolatedCursor:
    def __init__(self, connection):
        self.connection = connection
        self.row = None
        self.rows = []
        self.lastrowid = None
    def __enter__(self): return self
    def __exit__(self, *_): return False
    def execute(self, sql, params=()):
        store = self.connection.store
        compact = " ".join(sql.split())
        self.row, self.rows = None, []
        if compact.startswith("SELECT * FROM User_Accounts"):
            self.row = {"user_id": 5, "username": "unit-admin", "account_role": store.role,
                        "is_active": 1, "session_version": 1, "employee_id": None,
                        "must_change_password": 0}
        elif compact.startswith("SELECT * FROM Menu_Items WHERE menu_item_id="):
            item = store.items.get(params[0])
            self.row = dict(item) if item else None
            if self.row is not None and not store.has_image_column:
                self.row.pop("image_path", None)
        elif compact.startswith("SELECT image_path FROM Menu_Items LIMIT 0"):
            if not store.has_image_column:
                raise OperationalError(1054, "Unknown column 'image_path'")
        elif compact.startswith("SELECT * FROM Menu_Items ORDER BY"):
            self.rows = [dict(row) for _, row in sorted(store.items.items())]
        elif compact.startswith("SELECT menu_item_id FROM Menu_Items WHERE image_path="):
            self.row = next(({"menu_item_id": key} for key, row in store.items.items()
                             if row.get("image_path") == params[0]), None)
        elif compact.startswith("INSERT INTO Menu_Items"):
            if store.fail_menu_insert:
                raise RuntimeError("isolated insert failure")
            columns = compact.split("(", 1)[1].split(")", 1)[0].split(",")
            item = dict(zip(columns, params))
            identifier = store.next_id
            store.next_id += 1
            item.update(menu_item_id=identifier)
            item.setdefault("image_path", None)
            store.items[identifier] = item
            self.connection.lastrowid = self.lastrowid = identifier
        elif compact.startswith("UPDATE Menu_Items SET"):
            if "image_path" in compact:
                store.image_update_attempts += 1
            if store.fail_image_update and "image_path" in compact:
                raise RuntimeError("isolated update failure")
            assignments = compact.split(" SET ", 1)[1].split(" WHERE ", 1)[0].split(",")
            identifier = params[-1]
            for assignment, value in zip(assignments, params[:-1]):
                column = assignment.split("=", 1)[0].strip()
                store.items[identifier][column] = value
        elif compact.startswith("DELETE FROM Menu_Items WHERE"):
            store.items.pop(params[0], None)
        else:
            raise AssertionError(f"Unexpected isolated SQL: {compact}")
    def fetchone(self): return self.row
    def fetchall(self): return self.rows


def png_bytes():
    stream = BytesIO()
    Image.new("RGB", (32, 20), (196, 90, 58)).save(stream, format="PNG")
    return stream.getvalue()


class MenuManagementApiTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = IsolatedMenuStore()
        self.app = create_app({
            "TESTING": True,
            "SECRET_KEY": "isolated-test-secret-key-long-enough-123456",
            "DB_NAME": "restaurant_management_db",
            "DB_USER": "isolated-test-user",
            "DB_PASSWORD": "",
            "TEST_CONNECTION_FACTORY": self.store.connect,
            "MENU_UPLOAD_DIR": self.temp.name,
        })
        self.client = self.app.test_client()
        with self.client.session_transaction() as session:
            now = int(time())
            session.update(user_id=5, issued_at=now, expires_at=now + 900,
                           session_version=1, csrf_token="isolated-csrf")

    def tearDown(self): self.temp.cleanup()

    def post(self, path, **kwargs):
        headers = kwargs.pop("headers", {})
        headers["X-CSRF-Token"] = "isolated-csrf"
        response = self.client.post(path, headers=headers, **kwargs)
        request_stream = response.request.environ.get("wsgi.input")
        if request_stream is not None:
            request_stream.close()
        return response

    def test_category_normalization_create_update_and_delete(self):
        response = self.post("/api/menu-items", json={"item_code": "TEA", "item_name": "Çay",
                             "category": "  Sıcak   İçecekler  ", "current_price": "35.00"})
        self.assertEqual(response.status_code, 201)
        item = response.get_json()["data"]
        self.assertEqual(item["category"], "Sıcak İçecekler")
        self.assertIsNone(item["image_path"])
        invalid = self.post("/api/menu-items", json={"item_code": "X1", "item_name": "Test",
                              "category": " \t ", "current_price": "1.00"})
        self.assertEqual(invalid.status_code, 422)
        too_long = self.post("/api/menu-items", json={"item_code": "X2", "item_name": "Test",
                                "category": "x" * 61, "current_price": "1.00"})
        self.assertEqual(too_long.status_code, 422)
        updated = self.client.patch(f"/api/menu-items/{item['menu_item_id']}",
            json={"category": "  Soğuk     İçecekler "}, headers={"X-CSRF-Token": "isolated-csrf"})
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.get_json()["data"]["category"], "Soğuk İçecekler")
        deleted = self.client.delete(f"/api/menu-items/{item['menu_item_id']}",
            headers={"X-CSRF-Token": "isolated-csrf"})
        self.assertEqual(deleted.status_code, 204)
        self.assertNotIn(item["menu_item_id"], self.store.items)

    def test_image_upload_uses_decoded_content_and_preserves_old_file_safely(self):
        first = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "dish.jpg")})
        self.assertEqual(first.status_code, 200, first.get_data(as_text=True))
        first_path = first.get_json()["data"]["image_path"]
        first_file = Path(self.temp.name) / Path(first_path).name
        self.assertTrue(first_file.is_file())
        with Image.open(first_file) as image:
            self.assertEqual(image.format, "PNG")
        second = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "dish.svg")})
        self.assertEqual(second.status_code, 200, second.get_data(as_text=True))
        self.assertTrue(first_file.exists(), "replaced files are retained to protect possible shared references")
        second_path = second.get_json()["data"]["image_path"]
        self.assertTrue((Path(self.temp.name) / Path(second_path).name).is_file())

        # Updating ordinary fields without uploading a replacement must retain the current image.
        updated = self.client.patch("/api/menu-items/1", json={"category": "Yeni Kategori"},
                                    headers={"X-CSRF-Token": "isolated-csrf"})
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.get_json()["data"]["image_path"], second_path)

    def test_edit_existing_product_then_upload_preserves_id_and_product_data(self):
        original_id = self.store.items[1]["menu_item_id"]
        edited = self.client.patch("/api/menu-items/1", json={
            "item_code": "SOUP-01", "item_name": "Lentil Soup",
            "category": "Starter", "current_price": "90.00", "is_available": True,
        }, headers={"X-CSRF-Token": "isolated-csrf"})
        self.assertEqual(edited.status_code, 200, edited.get_data(as_text=True))
        self.assertEqual(edited.get_json()["data"]["menu_item_id"], original_id)

        uploaded = self.post("/api/menu-items/1/image",
                             data={"image": (BytesIO(png_bytes()), "soup.png")})
        self.assertEqual(uploaded.status_code, 200, uploaded.get_data(as_text=True))
        listed = self.client.get("/api/menu-items")
        self.assertEqual(listed.status_code, 200)
        products = listed.get_json()["data"]
        self.assertEqual(len(products), 1)
        self.assertEqual(products[0]["menu_item_id"], original_id)
        self.assertEqual(products[0]["item_code"], "SOUP-01")
        self.assertEqual(products[0]["item_name"], "Lentil Soup")
        self.assertTrue(products[0]["image_path"])

    def test_create_with_image_is_atomic_when_image_is_invalid_or_insert_fails(self):
        payload = {"item_code": "NEW", "item_name": "Yeni ürün", "category": "Yemek",
                   "current_price": "99.00", "is_available": True}
        invalid = self.post("/api/menu-items", data={
            "payload": json.dumps(payload),
            "image": (BytesIO(b"spoofed image"), "dish.png"),
        })
        self.assertEqual(invalid.status_code, 422)
        self.assertEqual(set(self.store.items), {1})
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])

        self.store.fail_menu_insert = True
        failed = self.post("/api/menu-items", data={
            "payload": json.dumps(payload),
            "image": (BytesIO(png_bytes()), "dish.png"),
        })
        self.assertEqual(failed.status_code, 500)
        self.assertEqual(set(self.store.items), {1})
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])

    def test_create_with_image_persists_product_and_image_reference_together(self):
        payload = {"item_code": "NEW", "item_name": "Yeni ürün", "category": "Yemek",
                   "current_price": "99.00", "is_available": True}
        response = self.post("/api/menu-items", data={
            "payload": json.dumps(payload),
            "image": (BytesIO(png_bytes()), "dish.png"),
        })
        self.assertEqual(response.status_code, 201, response.get_data(as_text=True))
        item = response.get_json()["data"]
        self.assertEqual(item["item_code"], "NEW")
        self.assertTrue(item["image_path"])
        self.assertTrue((Path(self.temp.name) / Path(item["image_path"]).name).is_file())

    def test_create_with_image_rejects_missing_migration_before_saving_file(self):
        self.store.has_image_column = False
        payload = {"item_code": "NEW", "item_name": "Yeni ürün", "category": "Yemek",
                   "current_price": "99.00", "is_available": True}
        failed = self.post("/api/menu-items", data={
            "payload": json.dumps(payload),
            "image": (BytesIO(png_bytes()), "dish.png"),
        })
        self.assertEqual(failed.status_code, 503)
        self.assertEqual(set(self.store.items), {1})
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])

    def test_create_with_image_retains_file_when_commit_outcome_is_uncertain(self):
        self.store.fail_commit = True
        payload = {"item_code": "NEW", "item_name": "Yeni ürün", "category": "Yemek",
                   "current_price": "99.00", "is_available": True}
        failed = self.post("/api/menu-items", data={
            "payload": json.dumps(payload),
            "image": (BytesIO(png_bytes()), "dish.png"),
        })
        self.assertEqual(failed.status_code, 500)
        self.assertEqual(set(self.store.items), {1})
        # A failed commit response can have an ambiguous outcome on a real connection.
        # Retaining the unique upload avoids deleting a file that may be referenced.
        self.assertEqual(len(list(Path(self.temp.name).iterdir())), 1)

    def test_invalid_upload_and_failed_database_update_leave_no_orphan(self):
        invalid = self.post("/api/menu-items/1/image", data={"image": (BytesIO(b"fake png"), "bad.png")})
        self.assertEqual(invalid.status_code, 422)
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])
        self.store.fail_image_update = True
        failed = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "dish.png")})
        self.assertEqual(failed.status_code, 500)
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])

    def test_failed_image_replacement_keeps_existing_reference_and_file(self):
        first = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "first.png")})
        self.assertEqual(first.status_code, 200)
        old_path = first.get_json()["data"]["image_path"]
        old_file = Path(self.temp.name) / Path(old_path).name
        self.store.fail_image_update = True
        failed = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "replacement.png")})
        self.assertEqual(failed.status_code, 500)
        self.assertEqual(self.store.items[1]["image_path"], old_path)
        self.assertTrue(old_file.is_file())
        self.assertEqual(list(Path(self.temp.name).iterdir()), [old_file])

    def test_missing_image_path_column_is_rejected_before_file_creation(self):
        self.store.has_image_column = False
        failed = self.post("/api/menu-items/1/image",
                           data={"image": (BytesIO(png_bytes()), "dish.png")})
        self.assertEqual(failed.status_code, 503)
        self.assertEqual(self.store.image_update_attempts, 0)
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])

    def test_oversized_upload_is_rejected_without_saving_a_file(self):
        payload = b"x" * (5 * 1024 * 1024 + 1)
        failed = self.post("/api/menu-items/1/image",
                           data={"image": (BytesIO(payload), "large.png")})
        self.assertEqual(failed.status_code, 422)
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])

    def test_cleanup_failure_is_logged_and_does_not_mask_database_error(self):
        self.store.fail_image_update = True
        with patch("backend.app.routes.unlink_menu_image", return_value=False):
            with self.assertLogs(self.app.logger.name, level="ERROR") as captured:
                failed = self.post("/api/menu-items/1/image",
                                   data={"image": (BytesIO(png_bytes()), "dish.png")})
        self.assertEqual(failed.status_code, 500)
        self.assertIn("New menu upload cleanup failed", " ".join(captured.output))
        # OS-level deletion failure can leave a file; it is reported rather than silently ignored.
        self.assertEqual(len(list(Path(self.temp.name).iterdir())), 1)

    def test_shared_image_reference_is_not_deleted_with_one_product(self):
        uploaded = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "dish.png")})
        self.assertEqual(uploaded.status_code, 200)
        relative = uploaded.get_json()["data"]["image_path"]
        self.store.items[2] = {**self.store.items[1], "menu_item_id": 2, "item_code": "DUP"}
        deleted = self.client.delete("/api/menu-items/1", headers={"X-CSRF-Token": "isolated-csrf"})
        self.assertEqual(deleted.status_code, 204)
        self.assertTrue((Path(self.temp.name) / Path(relative).name).is_file())

    def test_deleting_product_retains_its_image_for_possible_references(self):
        uploaded = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "dish.png")})
        relative = uploaded.get_json()["data"]["image_path"]
        deleted = self.client.delete("/api/menu-items/1", headers={"X-CSRF-Token": "isolated-csrf"})
        self.assertEqual(deleted.status_code, 204)
        self.assertTrue((Path(self.temp.name) / Path(relative).name).is_file())

    def test_staff_cannot_upload_menu_images(self):
        self.store.role = "STAFF"
        denied = self.post("/api/menu-items/1/image", data={"image": (BytesIO(png_bytes()), "dish.png")})
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(list(Path(self.temp.name).iterdir()), [])


if __name__ == "__main__":
    unittest.main()
