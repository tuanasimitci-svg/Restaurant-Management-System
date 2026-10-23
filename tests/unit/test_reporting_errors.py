"""Reporting query errors must not be presented as server connectivity errors."""
import unittest
from flask import Flask
from pymysql.err import OperationalError
from backend.app.errors import register_errors

class ReportErrorTests(unittest.TestCase):
    def test_collation_errors_are_sanitized_and_distinct_from_connection_failure(self):
        for number,status,code in [(1271,500,'database_query_error'),(1267,500,'database_query_error'),(2003,503,'database_unavailable')]:
            with self.subTest(number=number):
                app=Flask(__name__);register_errors(app)
                @app.get('/fixture')
                def fixture():raise OperationalError(number,'SYNTHETIC_PRIVATE_DIAGNOSTIC_NOT_FOR_RESPONSE')
                response=app.test_client().get('/fixture')
                self.assertEqual(response.status_code,status)
                self.assertEqual(response.json['error']['code'],code)
                self.assertNotIn('SYNTHETIC_PRIVATE',response.text)
