import pymysql
from flask import jsonify
from werkzeug.exceptions import HTTPException


class APIError(Exception):
    def __init__(self, message, status=422, code="validation_error"):
        self.message, self.status, self.code = message, status, code


def register_errors(app):
    @app.errorhandler(APIError)
    def business_error(error):
        return jsonify(error={"code": error.code, "message": error.message}), error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error={"code": "http_error", "message": error.description}), error.code

    @app.errorhandler(pymysql.MySQLError)
    def database_error(error):
        number = error.args[0] if error.args else 0
        if number in (1062, 1451):
            status, code, message = 409, "conflict", "Duplicate value or referenced historical record"
        elif number in (1452, 1048, 4025, 1644, 1406, 1264):
            status, code, message = 422, "database_constraint", "Database rejected invalid data"
        elif number in (1205, 1213):
            status, code, message = 503, "transaction_busy", "Transaction busy; retry the complete request"
        else:
            status, code, message = 503, "database_unavailable", "Database operation unavailable"
        # Never log exception payloads: they can contain data or connection credentials.
        app.logger.warning("Database request failed; error code %s", number)
        return jsonify(error={"code": code, "message": message}), status

    @app.errorhandler(Exception)
    def unexpected_error(error):
        app.logger.error("Unexpected request failure: %s", type(error).__name__)
        return jsonify(error={"code": "internal_error", "message": "Unexpected server error"}), 500
