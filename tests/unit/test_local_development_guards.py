"""Local-launch/provision guards; all network/process activity is mocked."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch,MagicMock
from tools.run_local import local_config
from tools.setup_local_dev import bootstrap,MARKER


class LocalDevelopmentGuardTests(unittest.TestCase):
    def test_remote_shared_and_existing_server_ports_refused(self):
        with tempfile.TemporaryDirectory() as name:
            config=Path(name)/'private.env'
            base='DB_NAME=restaurant_management_db\nDB_USER=synthetic\nDB_PASSWORD=<LOCAL_PRIVATE_PASSWORD>\nSECRET_KEY=<LOCAL_RANDOM_SECRET_AT_LEAST_32_CHARACTERS>\nLOCAL_DB_DATA_DIR=C:/synthetic/data\n'
            for host,port in [('100.100.66.119',13316),('127.0.0.1',3306),('127.0.0.1',3308),('127.0.0.1',3316),('127.0.0.1',13316)]:
                config.write_text(base+f'DB_HOST={host}\nDB_PORT={port}\n')
                with self.assertRaises(ValueError):local_config(config)
            config.write_text(base+'DB_HOST=127.0.0.1\nDB_PORT=13417\n')
            self.assertEqual(local_config(config)['DB_PORT'],'13417')

    def test_unmarked_existing_data_refused_before_any_database_connection(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);(root/'data').mkdir()
            with patch('tools.setup_local_dev.private_directory',return_value=root),patch('tools.setup_local_dev.pymysql.connect') as connect,patch('tools.setup_local_dev.subprocess.Popen') as spawn:
                with self.assertRaises(ValueError):bootstrap(root/'bin',root,root/'absent.env')
                connect.assert_not_called();spawn.assert_not_called()

    def test_mismatched_server_identity_refused_before_installation(self):
        with tempfile.TemporaryDirectory() as name:
            root=Path(name);(root/'data').mkdir();(root/'data'/MARKER).touch()
            connection=MagicMock();connection.cursor.return_value.__enter__.return_value.fetchone.return_value={'port':13316,'datadir':str(root/'data')}
            with patch('tools.setup_local_dev.private_directory',return_value=root),patch('tools.setup_local_dev.socket.create_connection'),patch('tools.setup_local_dev.pymysql.connect',return_value=connection),patch('tools.setup_local_dev.install') as install:
                with self.assertRaises(ValueError):bootstrap(root/'bin',root,root/'absent.env')
                install.assert_not_called();connection.rollback.assert_called();connection.close.assert_called()
