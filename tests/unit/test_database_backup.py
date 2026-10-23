"""Offline tests for safe backup publication. No DB process/network is used."""
import io
import json
import gzip
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from tools.backup_database import backup,outside_repository,ROOT


class Process:
    def __init__(self,code=0):self.stdout=io.BytesIO(b'-- synthetic fixture only\nSELECT 1;\n');self.code=code
    def __enter__(self):return self
    def __exit__(self,*args):self.stdout.close()
    def wait(self):return self.code


class BackupTests(unittest.TestCase):
    def test_rejects_repository_paths(self):
        with self.assertRaises(ValueError):outside_repository(ROOT/'backups')
        with self.assertRaises(ValueError):outside_repository(ROOT/'backend/.env')

    def test_success_publishes_compressed_backup_hash_and_status(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);config=root/'private.ini';config.write_text('[client]\nhost=127.0.0.1\nuser=synthetic\n')
            with patch('tools.backup_database.subprocess.Popen',return_value=Process()) as spawn:
                path=backup('mysqldump',config,'restaurant_management_db',root/'output')
            self.assertIn('--single-transaction',spawn.call_args.args[0])
            self.assertIn('--skip-lock-tables',spawn.call_args.args[0])
            self.assertFalse(any('password=' in arg for arg in spawn.call_args.args[0]))
            self.assertIn(b'SELECT 1',gzip.decompress(path.read_bytes()))
            manifest=json.loads(path.with_suffix(path.suffix+'.json').read_text())
            self.assertEqual(len(manifest['sha256']),64)
            self.assertTrue(json.loads((root/'output/backup-status.json').read_text())['success'])
            self.assertEqual(list((root/'output').glob('*.partial')),[])

    def test_failed_dump_never_publishes_success(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);config=root/'private.ini';config.write_text('[client]\nhost=127.0.0.1\nuser=synthetic\n')
            with patch('tools.backup_database.subprocess.Popen',return_value=Process(1)):
                with self.assertRaises(RuntimeError):backup('mysqldump',config,'restaurant_management_db',root/'output')
            self.assertEqual(list((root/'output').glob('*.sql.gz')),[])
            self.assertFalse(json.loads((root/'output/backup-status.json').read_text())['success'])
