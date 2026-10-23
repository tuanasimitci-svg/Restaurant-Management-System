"""Closed shared/local profile validation. Synthetic config only; no DB access."""
import unittest
from unittest.mock import patch
from backend.app import create_app
from backend.app.database_scope import validate_database_scope
from tools.run_shared import shared_settings
from pathlib import Path


class DashboardProfileTests(unittest.TestCase):
    def test_shared_profile_accepts_only_explicit_destination_scope(self):
        config=dict(DB_PROFILE='tailscale-shared',DB_NAME='turquoise_shared_db',DB_HOST='100.100.66.119',DB_PORT=13316)
        validate_database_scope(config)
        for override in [dict(DB_PROFILE='local'),dict(DB_NAME='restaurant_management_db'),dict(DB_HOST='192.168.1.10'),dict(DB_PORT=3306)]:
            with self.assertRaises(ValueError):validate_database_scope({**config,**override})

    def test_app_factory_uses_explicit_shared_profile_without_connecting(self):
        with patch('backend.app.db.pymysql.connect',side_effect=AssertionError('Network forbidden')) as network:
            app=create_app(dict(DB_PROFILE='tailscale-shared',DB_NAME='turquoise_shared_db',DB_HOST='100.100.66.119',DB_PORT=13316,DB_USER='synthetic',SECRET_KEY='<SYNTHETIC_SESSION_SECRET_NOT_A_REAL_CREDENTIAL>'))
            self.assertEqual(app.config['DB_NAME'],'turquoise_shared_db')
            self.assertEqual(app.test_client().get('/login').status_code,200)
            self.assertEqual(app.test_client().get('/api/reports/dashboard').status_code,401)
            network.assert_not_called()

    def test_shared_launcher_refuses_checkout_private_file_and_wrong_identity(self):
        with self.assertRaises(ValueError):shared_settings(Path(__file__).resolve().parents[2]/'secret.env')
        with patch('tools.run_shared.dotenv_values',return_value={'DB_HOST':'127.0.0.1'}):
            with self.assertRaises(ValueError):shared_settings(Path(__file__).resolve().parents[3]/'synthetic-private.env')
