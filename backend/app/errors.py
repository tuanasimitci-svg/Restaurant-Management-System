import pymysql
from flask import jsonify
from werkzeug.exceptions import HTTPException


# Messages written for end users. Other APIError texts are internal diagnostics and are
# replaced by a generic message before reaching the client.
PUBLIC_MESSAGES = set()


def public(message):
    """Mark a message as safe and meant to be shown to users; returns it unchanged."""
    PUBLIC_MESSAGES.add(message)
    return message


class APIError(Exception):
    def __init__(self, message, status=422, code="validation_error"):
        self.message, self.status, self.code = message, status, code


def register_errors(app):
    @app.errorhandler(APIError)
    def business_error(error):
        translations = {
            "Reservation overlaps an active booking": "This table is reserved at that time. Choose another table or time.",
            "Party size exceeds table capacity": "The party size exceeds the table capacity.",
            "Payment exceeds the outstanding balance": "The payment cannot exceed the remaining balance.",
            "Table already has a live order": "This table already has an open order.",
            "Table already has a seated reservation": "A reservation is seated at this table.",
            "Table is inactive": "This table is out of service.",
            "Only OPEN orders accept item changes": "Only open orders can have their items changed.",
            "Only OPEN orders can be billed": "Only open orders can be billed.",
            "Billing requires items and a reconciled total": "Add items before billing; the total must reconcile.",
            "Terminal orders cannot be cancelled": "Completed or cancelled orders cannot be changed.",
            "Paid orders require a refund workflow; cancellation is prohibited": "Orders with payments cannot be cancelled. Refunds are not supported.",
            "Payments require a BILLED order": "Prepare the bill before taking payment.",
            "Payment reference was used with a different payload": "This payment reference was used for a different payment.",
            "Only confirmed, unfulfilled reservations can be edited or cancelled": "Only confirmed, unused reservations can be changed.",
            "Linked reservation must be managed through its order": "Manage this reservation through its order.",
            "Active employee with an appropriate role required": "Choose an active staff member with a suitable role.",
            "Cannot deactivate a table with active commitments": "A table with active orders or reservations cannot be taken out of service.",
            "Cannot reduce capacity below existing commitments": "Capacity cannot be reduced below existing reservations.",
            "Reservation must be confirmed and match the order customer/table": "The reservation's customer and table must match the order.",
            "Reservation is already fulfilled": "The reservation has already been used.",
            "ends_at must be later than starts_at": "The end time must be after the start.",
        }
        message = translations.get(error.message)
        if message is None:
            # User-facing messages are registered with public(); hide SQL/field diagnostics.
            message = error.message if error.message in PUBLIC_MESSAGES else (
                "Record not found." if error.status == 404 else
                "The action conflicts with the current records." if error.status == 409 else
                "Check the form fields." if error.status == 422 else "The action could not be completed.")
        return jsonify(error={"code": error.code, "message": message}), error.status

    @app.errorhandler(HTTPException)
    def http_error(error):
        messages = {400: "Invalid request data.", 404: "Page or record not found.", 405: "This action is not supported."}
        return jsonify(error={"code": "http_error", "message": messages.get(error.code, "The request could not be completed.")}), error.code

    @app.errorhandler(pymysql.MySQLError)
    def database_error(error):
        number = error.args[0] if error.args else 0
        if number in (1062, 1451):
            status, code, message = 409, "conflict", "Duplicate value or referenced historical record"
        elif number in (1452, 1048, 4025, 1644, 1406, 1264):
            status, code, message = 422, "database_constraint", "Database rejected invalid data"
        elif number in (1267, 1270, 1271):
            status, code, message = 500, "database_query_error", "Report query could not be processed"
        elif number in (1205, 1213):
            status, code, message = 503, "transaction_busy", "Transaction busy; retry the complete request"
        else:
            status, code, message = 503, "database_unavailable", "Database operation unavailable"
        # Never log exception payloads: they can contain data or connection credentials.
        app.logger.warning("Database request failed; error code %s", number)
        translated = {"conflict": "The record already exists or is used by past transactions.",
                      "database_constraint": "The database rejected invalid data.",
                      "transaction_busy": "Busy. Try again shortly.",
                      "database_query_error": "The report query failed. Tell your manager.",
                      "database_unavailable": "Cannot reach the database."}
        return jsonify(error={"code": code, "message": translated[code]}), status

    @app.errorhandler(Exception)
    def unexpected_error(error):
        app.logger.error("Unexpected request failure: %s", type(error).__name__)
        return jsonify(error={"code": "internal_error", "message": "Unexpected server error."}), 500
