import re
import json
from datetime import datetime, time, timedelta
from decimal import Decimal, InvalidOperation

from flask import Blueprint, current_app, jsonify, request, g
from pymysql.err import OperationalError

from . import services as s
from .db import all_rows, one, transaction
from .errors import APIError, public
from .menu_images import InvalidMenuImage, store_menu_image, unlink_menu_image
from .validation import body, boolean, choice, day, email, integer, money, page, text, timestamp

api = Blueprint("api", __name__)
nullable_id = lambda v: None if v is None else integer(v)
short_notes = lambda v: text(v, 500, True)
CUSTOMER = {"first_name": lambda v: text(v, 80), "last_name": lambda v: text(v, 80),
            "phone": lambda v: text(v, 25, True), "email": email}
MENU = {"item_code": lambda v: text(v, 30), "item_name": lambda v: text(v, 120),
        "item_name_tr": lambda v: None if v is None or (isinstance(v, str) and not v.strip()) else text(v, 120),
        "description": short_notes, "category": lambda v: category(v),
        "current_price": lambda v: money(v, "99999999.99"), "is_available": boolean}
EMPLOYEE = {"employee_code": lambda v: text(v, 30), "first_name": lambda v: text(v, 80),
            "last_name": lambda v: text(v, 80), "role": choice("MANAGER", "WAITER", "CASHIER", "CHEF"),
            "email": email, "hired_on": day, "is_active": boolean}
RESERVATION = {"customer_id": integer, "table_id": integer, "starts_at": timestamp, "ends_at": timestamp,
               "party_size": lambda v: integer(v, 1, 100), "notes": short_notes}
ITEM = {"menu_item_id": integer, "quantity": lambda v: integer(v, 1, 999), "notes": short_notes}
PAYMENT = {"order_id": integer, "employee_id": integer, "amount": money,
           "method": choice("CASH", "CARD", "BANK_TRANSFER"), "payment_reference": lambda v: text(v, 80)}
PAYMENT_LINE = {"line_number": lambda v: integer(v, 1, 65535), "quantity": lambda v: integer(v, 1, 999)}


def payment_lines(value):
    """Optional item selection for a payment: [{line_number, quantity}], each line once."""
    if not isinstance(value, list) or not 1 <= len(value) <= 200:
        raise ValueError("must be a list of 1 to 200 order lines")
    lines = [body(PAYMENT_LINE, tuple(PAYMENT_LINE), payload=item) for item in value]
    if len({line["line_number"] for line in lines}) != len(lines):
        raise ValueError("each order line may appear once")
    return lines


@api.before_request
def limit_api_payloads():
    if request.content_length is None:
        return
    image_upload = (request.endpoint == "api.menu_item_image" or
                    request.path == "/api/menu-items" and request.method == "POST" and
                    request.mimetype == "multipart/form-data")
    limit = (current_app.config["MENU_IMAGE_MAX_BYTES"] + 256 * 1024
             if image_upload else current_app.config["API_JSON_MAX_BYTES"])
    if request.content_length > limit:
        raise APIError(public("The request is too large."), 413, "payload_too_large")


def category(value):
    if not isinstance(value, str):
        raise ValueError("must be nonblank text within 60 characters")
    normalized = re.sub(r"\s+", " ", value).strip()
    if not normalized or len(normalized) > 60:
        raise ValueError("must be nonblank text within 60 characters")
    return normalized


@api.get("/health")
@transaction
def health(c):
    row = one(c, "SELECT DATABASE() AS database_name, VERSION() AS server_version")
    if g.principal["account_role"] == "STAFF":
        return jsonify(data={"status": "ok"})
    return jsonify(data={"status": "ok", **row})


def register_entity(entity, fields, required, defaults):
    table, key = s.ENTITIES[entity]

    @transaction
    def listing(c):
        limit, offset = page()
        return jsonify(data=all_rows(c, f"SELECT * FROM {table} ORDER BY {key} LIMIT %s OFFSET %s", (limit, offset)))

    @transaction
    def detail(c, identifier):
        return jsonify(data=s.entity_get(c, entity, identifier))

    @transaction
    def create(c):
        image_path = None
        uploads = []
        if entity == "menu-items" and request.mimetype == "multipart/form-data":
            try:
                payload = json.loads(request.form.get("payload", ""))
            except (TypeError, ValueError) as error:
                raise APIError(public("Invalid item details.")) from error
            data = body(fields, required, defaults, payload=payload)
            uploads = request.files.getlist("image")
            if len(uploads) != 1:
                for upload in uploads:
                    upload.close()
                raise APIError(public("The photo is missing or invalid."))
            try:
                c.execute("SELECT image_path FROM Menu_Items LIMIT 0")
            except OperationalError as error:
                uploads[0].close()
                if error.args and error.args[0] == 1054:
                    raise APIError(public("The menu photo migration must be applied before uploading photos."), 503, "migration_required") from error
                raise
            try:
                image_path = store_menu_image(uploads[0], current_app.config["MENU_UPLOAD_DIR"], current_app.config["MENU_IMAGE_MAX_BYTES"])
            except InvalidMenuImage as error:
                raise APIError(str(error)) from error
            finally:
                uploads[0].close()
            data["image_path"] = image_path
        else:
            data = body(fields, required, defaults)
        try:
            identifier = s.insert(c, table, data)
            result = s.entity_get(c, entity, identifier)
        except Exception:
            if image_path and not unlink_menu_image(image_path, current_app.config["MENU_UPLOAD_DIR"]):
                current_app.logger.error("New menu upload cleanup failed")
            raise
        return jsonify(data=result), 201

    @transaction
    def change(c, identifier):
        data = body(fields, partial=True)
        if entity == 'employees':
            account = one(c, 'SELECT user_id FROM User_Accounts WHERE employee_id=%s FOR UPDATE', (identifier,))
            if account and ('is_active' in data or 'role' in data):
                c.execute('UPDATE User_Accounts SET session_version=session_version+1 WHERE user_id=%s', (account['user_id'],))
        s.entity_get(c, entity, identifier, True)
        s.update(c, table, key, identifier, data)
        return jsonify(data=s.entity_get(c, entity, identifier))

    @transaction
    def delete(c, identifier):
        s.entity_get(c, entity, identifier, True)
        c.execute(f"DELETE FROM {table} WHERE {key}=%s", (identifier,))
        return "", 204

    for suffix, handler, methods, name in (
        ("", listing, ["GET"], "list"), ("", create, ["POST"], "create"),
        ("/<int:identifier>", detail, ["GET"], "get"),
        ("/<int:identifier>", change, ["PATCH"], "update"),
        ("/<int:identifier>", delete, ["DELETE"], "delete"),
    ):
        api.add_url_rule("/" + entity + suffix, entity + "_" + name, handler, methods=methods)


register_entity("customers", CUSTOMER, ("first_name", "last_name"), {"phone": None, "email": None})
register_entity("menu-items", MENU, ("item_code", "item_name", "category", "current_price"), {"item_name_tr": None, "description": None, "is_available": True})
register_entity("employees", EMPLOYEE, ("employee_code", "first_name", "last_name", "role", "hired_on"), {"email": None, "is_active": True})


@api.post("/menu-items/<int:identifier>/image")
@transaction
def menu_item_image(c, identifier):
    uploads = request.files.getlist("image")
    if len(uploads) != 1:
        for upload in uploads:
            upload.close()
        raise APIError(public("Choose a single photo."))
    row = s.entity_get(c, "menu-items", identifier, True)
    if "image_path" not in row:
        uploads[0].close()
        raise APIError(public("The menu photo migration must be applied before uploading photos."), 503, "migration_required")
    try:
        image_path = store_menu_image(uploads[0], current_app.config["MENU_UPLOAD_DIR"], current_app.config["MENU_IMAGE_MAX_BYTES"])
    except InvalidMenuImage as error:
        raise APIError(str(error)) from error
    finally:
        uploads[0].close()
    try:
        s.update(c, "Menu_Items", "menu_item_id", identifier, {"image_path": image_path})
    except Exception:
        if not unlink_menu_image(image_path, current_app.config["MENU_UPLOAD_DIR"]):
            current_app.logger.error("New menu upload cleanup failed")
        raise
    return jsonify(data={"image_path": image_path})


@api.get("/tables")
@transaction
def tables(c):
    limit, offset = page()
    # Reservation state and present occupancy are different facts.
    rows = all_rows(c, """SELECT t.*,
        EXISTS(SELECT 1 FROM Orders o JOIN v_order_balances b ON b.order_id=o.order_id
               WHERE o.table_id=t.table_id AND o.status IN ('OPEN','BILLED')
               AND (b.balance_due>0 OR (o.status='OPEN' AND b.total_amount=0 AND b.paid_amount=0))) AS is_occupied,
        EXISTS(SELECT 1 FROM Reservations r WHERE r.table_id=t.table_id AND r.status='SEATED') AS has_seated_party
        FROM Restaurant_Tables t ORDER BY t.table_number LIMIT %s OFFSET %s""", (limit, offset))
    return jsonify(data=rows)


@api.get("/tables/<int:identifier>/orders")
@transaction
def table_orders(c, identifier):
    s.require(one(c, "SELECT table_id FROM Restaurant_Tables WHERE table_id=%s LOCK IN SHARE MODE", (identifier,)), "Table")
    limit, offset = page()
    return jsonify(data=all_rows(c, """SELECT b.*, o.table_id, t.table_number, o.ordered_at
        FROM v_order_balances b JOIN Orders o ON o.order_id=b.order_id
        JOIN Restaurant_Tables t ON t.table_id=o.table_id
        WHERE o.table_id=%s AND o.status IN ('OPEN','BILLED')
          AND (b.balance_due>0 OR (o.status='OPEN' AND b.total_amount=0 AND b.paid_amount=0))
        ORDER BY o.order_id DESC LIMIT %s OFFSET %s""", (identifier, limit, offset)))


@api.post("/tables")
@transaction
def table_create(c):
    fields = {"table_number": lambda v: integer(v, 1, 65535),
              "capacity": lambda v: integer(v, 1, 100), "is_active": boolean}
    data = body(fields, ("table_number", "capacity"), {"is_active": True})
    return jsonify(data=s.create_table(c, data)), 201


@api.patch("/tables/<int:identifier>")
@transaction
def table_change(c, identifier):
    fields = {"capacity": lambda v: integer(v, 1, 100), "is_active": boolean}
    return jsonify(data=s.change_table(c, identifier, body(fields, partial=True)))


@api.get("/tables/<int:identifier>/availability")
@transaction
def availability(c, identifier):
    try:
        start, end = timestamp(request.args.get("starts_at")), timestamp(request.args.get("ends_at"))
        if end <= start:
            raise ValueError("ends_at must be later than starts_at")
    except (ValueError, TypeError) as error:
        raise APIError(str(error)) from error
    table = s.require(one(c, "SELECT * FROM Restaurant_Tables WHERE table_id=%s", (identifier,)), "Table")
    rows = all_rows(c, """SELECT reservation_id FROM Reservations WHERE table_id=%s
        AND status IN ('CONFIRMED','SEATED') AND starts_at < %s AND ends_at > %s""", (identifier, end, start))
    return jsonify(data={"table_id": identifier, "capacity": table["capacity"],
                         "available": bool(table["is_active"] and not rows), "conflicting_reservations": rows,
                         "advisory": True})


@api.get("/reservations")
@transaction
def reservations(c):
    limit, offset = page()
    where, params = "", ()
    if "date" in request.args:
        try:
            value = request.args["date"]
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
                raise ValueError("use YYYY-MM-DD")
            start = datetime.combine(day(value), time.min)
            end = start + timedelta(days=1)
        except (ValueError, TypeError, OverflowError) as error:
            raise APIError(public("date: enter a valid YYYY-MM-DD date (1000-01-01 – 9999-12-30).")) from error
        # DATETIME values represent local Europe/Istanbul time, not UTC.
        # Half-open intervals exclude reservations ending at this day's midnight.
        where, params = " WHERE starts_at < %s AND ends_at > %s", (end, start)
    return jsonify(data=all_rows(c, "SELECT * FROM Reservations" + where +
                                " ORDER BY starts_at, reservation_id LIMIT %s OFFSET %s", (*params, limit, offset)))


@api.post("/reservations")
@transaction
def reservation_create(c):
    payload = request.get_json()
    if not isinstance(payload, dict):
        raise APIError(public("A JSON object is required for the reservation."))
    if ("customer_id" in payload) == ("new_customer" in payload):
        raise APIError(public("Send either an existing customer or new customer details, not both."))

    def new_customer(value):
        return body(CUSTOMER, ("first_name", "last_name"), {"phone": None, "email": None}, payload=value)

    data = body({**RESERVATION, "new_customer": new_customer},
                ("table_id", "starts_at", "ends_at", "party_size"), {"notes": None}, payload=payload)
    return jsonify(data=s.create_reservation(c, data)), 201


@api.patch("/reservations/<int:identifier>")
@transaction
def reservation_change(c, identifier):
    return jsonify(data=s.change_reservation(c, identifier, body(RESERVATION, partial=True)))


@api.post("/reservations/<int:identifier>/cancel")
@transaction
def reservation_cancel(c, identifier):
    body({})
    return jsonify(data=s.change_reservation(c, identifier, {}, True))


def item_list(value):
    if not isinstance(value, list) or len(value) > 100:
        raise ValueError("items must be a list of at most 100 objects")
    result = []
    for line in value:
        if not isinstance(line, dict) or set(line) - set(ITEM) or not {"menu_item_id", "quantity"} <= set(line):
            raise ValueError("invalid item fields")
        result.append({key: ITEM[key](val) for key, val in {"notes": None, **line}.items()})
    return result


@api.get("/orders")
@transaction
def orders(c):
    limit, offset = page()
    # Order creator, never Payments.employee_id (the receiving employee).
    creator_column = ", NULLIF(TRIM(CONCAT_WS(' ', e.first_name, e.last_name)), '') AS order_employee_name" if g.principal['account_role'] == 'ADMIN' else ""
    creator_join = "LEFT JOIN Employees e ON e.employee_id=o.employee_id" if creator_column else ""
    rows = all_rows(c, f"""SELECT b.*, o.table_id, t.table_number, o.ordered_at{creator_column}
        FROM v_order_balances b JOIN Orders o ON o.order_id=b.order_id
        LEFT JOIN Restaurant_Tables t ON t.table_id=o.table_id
        {creator_join}
        ORDER BY b.order_id DESC LIMIT %s OFFSET %s""", (limit, offset))
    return jsonify(data=s.attach_item_lines(c, list(rows)))


@api.post("/orders")
@transaction
def order_create(c):
    fields = {"customer_id": nullable_id, "table_id": nullable_id, "employee_id": integer,
              "order_type": choice("DINE_IN", "TAKEAWAY"), "reservation_id": nullable_id, "items": item_list}
    data = body(fields, ("employee_id", "order_type"), {"customer_id": None, "table_id": None, "items": []})
    from .auth import attributed_employee
    attributed_employee(data["employee_id"])
    return jsonify(data=s.create_order(c, data)), 201


@api.get("/orders/<int:identifier>")
@transaction
def order_get(c, identifier):
    s.order_lock(c, identifier)
    return jsonify(data=s.order_details(c, identifier))


@api.post("/orders/<int:identifier>/items")
@transaction
def item_create(c, identifier):
    data = body(ITEM, ("menu_item_id", "quantity"), {"notes": None})
    return jsonify(data=s.add_item(c, identifier, data)), 201


def edited_lines(value, minimum=0):
    if not isinstance(value, list) or len(value) > 65535:
        raise ValueError("Invalid order line list")
    result, seen = [], set()
    for row in value:
        if not isinstance(row, dict) or set(row) != {"line_number", "quantity"}:
            raise ValueError("Expected line_number and quantity")
        line = integer(row["line_number"], 1, 65535)
        quantity = integer(row["quantity"], minimum, 999)
        if line in seen:
            raise ValueError("Duplicate order line")
        seen.add(line)
        result.append(dict(line_number=line, quantity=quantity))
    return result


def expected_lines(value):
    if not isinstance(value, list) or len(value) > 65535:
        raise ValueError("Invalid order snapshot")
    lines = []
    for row in value:
        if not isinstance(row, dict) or set(row) != {"line_number", "quantity", "menu_item_id", "unit_price"}:
            raise ValueError("Invalid order snapshot fields")
        lines.append(dict(line_number=integer(row["line_number"], 1, 65535),
                          quantity=integer(row["quantity"], 1, 999),
                          menu_item_id=integer(row["menu_item_id"]), unit_price=money(row["unit_price"])))
    if len({row["line_number"] for row in lines}) != len(lines):
        raise ValueError("Duplicate order snapshot line")
    return lines


@api.put("/orders/<int:identifier>/items")
@transaction
def items_replace(c, identifier):
    fields = {"expected_items": expected_lines, "items": edited_lines, "additions": item_list}
    data = body(fields, tuple(fields))
    return jsonify(data=s.replace_order_items(c, identifier, data))


@api.patch("/orders/<int:identifier>/items/<int:line>")
@transaction
def item_change(c, identifier, line):
    return jsonify(data=s.change_item(c, identifier, line, body({"quantity": ITEM["quantity"]}, ("quantity",))))


@api.delete("/orders/<int:identifier>/items/<int:line>")
@transaction
def item_delete(c, identifier, line):
    return jsonify(data=s.change_item(c, identifier, line))


@api.post("/orders/<int:identifier>/bill")
@transaction
def order_bill(c, identifier):
    body({})
    return jsonify(data=s.transition_order(c, identifier, "bill"))


@api.post("/orders/<int:identifier>/cancel")
@transaction
def order_cancel(c, identifier):
    body({})
    return jsonify(data=s.transition_order(c, identifier, "cancel"))


@api.post("/payments")
@transaction
def payment_create(c):
    from .auth import attributed_employee
    staff = g.principal['account_role'] == 'STAFF'
    data = body({**PAYMENT, "expected_table_id": nullable_id, "items": payment_lines}, tuple(k for k in PAYMENT if k != 'employee_id') if staff else tuple(PAYMENT))
    if staff:
        if 'employee_id' in data:
            attributed_employee(data['employee_id'])
        data['employee_id'] = g.principal['employee_id']
    if g.principal["account_role"] == "STAFF" and data["method"] not in ("CASH", "CARD"):
        raise APIError(public("Choose cash or card."), 403, "forbidden")
    row, created = s.record_payment(c, data)
    if created:
        c.execute("INSERT INTO Payment_Actors (payment_id,user_id) VALUES (%s,%s)", (row["payment_id"], g.principal["user_id"]))
    elif g.principal["account_role"] == "STAFF":
        actor = one(c, "SELECT user_id FROM Payment_Actors WHERE payment_id=%s", (row["payment_id"],))
        if not actor or actor["user_id"] != g.principal["user_id"]:
            raise APIError(public("This payment reference belongs to another bill."), 409, "business_conflict")
    return jsonify(data=row, idempotent_replay=not created), 201 if created else 200


@api.get("/payments")
@transaction
def payments(c):
    limit, offset = page()
    identifier = request.args.get("order_id")
    if g.principal["account_role"] == "STAFF" and identifier is None:
        raise APIError(public("Choose an order for the payment history."), 403, "forbidden")
    if identifier is not None:
        try:
            identifier = integer(int(identifier))
        except ValueError as error:
            raise APIError("Invalid order_id") from error
        return jsonify(data=all_rows(c, "SELECT * FROM Payments WHERE order_id=%s ORDER BY payment_id LIMIT %s OFFSET %s", (identifier, limit, offset)))
    return jsonify(data=all_rows(c, "SELECT * FROM Payments ORDER BY payment_id DESC LIMIT %s OFFSET %s", (limit, offset)))


@api.get("/employee-options")
@transaction
def employee_options(c):
    sql = "SELECT employee_id,first_name,last_name,role FROM Employees WHERE is_active=1 AND role IN ('MANAGER','WAITER','CASHIER')"
    params = ()
    if g.principal["account_role"] == "STAFF":
        sql += " AND employee_id=%s"
        params = (g.principal["employee_id"],)
    return jsonify(data=all_rows(c, sql + " ORDER BY employee_id", params))


@api.get("/payments/<int:identifier>/attribution")
@transaction
def payment_attribution(c, identifier):
    row = s.require(one(c, """SELECT p.payment_id,p.employee_id,e.first_name,e.last_name,a.user_id,u.username
      FROM Payments p JOIN Employees e ON e.employee_id=p.employee_id
      LEFT JOIN Payment_Actors a ON a.payment_id=p.payment_id
      LEFT JOIN User_Accounts u ON u.user_id=a.user_id WHERE p.payment_id=%s""", (identifier,)), "Payment")
    if g.principal["account_role"] == "STAFF":
        row.pop("user_id"); row.pop("username")
    return jsonify(data=row)


# A closed order is recognized only after its full amount has been collected.
# The schema has no refunds/payment-status model; do not invent one here.
RECOGNIZED_ORDER = """o.status='CLOSED' AND o.closed_at >= %s AND o.closed_at < %s
    AND COALESCE((SELECT SUM(p.amount) FROM Payments p WHERE p.order_id=o.order_id),0) >= o.total_amount"""


def report_range():
    try:
        start = timestamp(request.args.get("start", "1000-01-01T00:00:00"))
        end = timestamp(request.args.get("end", "9999-12-31T23:59:59"))
        if end <= start:
            raise ValueError("end must be after start")
        return start, end
    except (ValueError, TypeError) as error:
        raise APIError(str(error)) from error


@api.get("/reports/daily-sales")
@transaction
def daily_sales(c):
    start, end = report_range()
    return jsonify(data=all_rows(c, f"""SELECT DATE(o.closed_at) AS sales_date, COUNT(*) AS order_count,
        SUM(o.total_amount) AS sales_amount FROM Orders o WHERE {RECOGNIZED_ORDER}
        GROUP BY DATE(o.closed_at) ORDER BY sales_date""", (start, end)))


@api.get("/reports/revenue")
@transaction
def revenue(c):
    start, end = report_range()
    return jsonify(data=one(c, f"""SELECT COUNT(*) AS order_count, COALESCE(SUM(o.total_amount),0) AS total_revenue,
        COALESCE(ROUND(AVG(o.total_amount),2),0) AS average_order_amount
        FROM Orders o WHERE {RECOGNIZED_ORDER}""", (start, end)))


@api.get("/reports/top-items")
@transaction
def top_items(c):
    start, end = report_range()
    limit, offset = page()
    return jsonify(data=all_rows(c, f"""SELECT m.menu_item_id, m.item_name, m.item_name_tr, SUM(i.quantity) AS quantity_sold,
        SUM(i.quantity*i.unit_price) AS item_revenue FROM Order_Items i
        JOIN Orders o ON o.order_id=i.order_id JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id
        WHERE {RECOGNIZED_ORDER}
        GROUP BY m.menu_item_id,m.item_name,m.item_name_tr ORDER BY quantity_sold DESC,m.menu_item_id LIMIT %s OFFSET %s""", (start, end, limit, offset)))


from .account_management import register_account_routes
register_account_routes(api)


@api.get("/reports/category-revenue")
@transaction
def category_revenue(c):
    start, end = report_range()
    return jsonify(data=all_rows(c, f"""SELECT m.category, SUM(i.quantity*i.unit_price) AS revenue
        FROM Order_Items i JOIN Orders o ON o.order_id=i.order_id
        JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id
        WHERE {RECOGNIZED_ORDER}
        GROUP BY m.category ORDER BY revenue DESC,m.category""", (start, end)))


def payment_history_filters(args):
    """Inclusive local dates, converted to a half-open UTC+03 database range."""
    clauses, params = [], []
    try:
        start = day(args['start_date']) if args.get('start_date') else None
        end = day(args['end_date']) if args.get('end_date') else None
        if start and end and start > end:
            raise ValueError(public('The start date cannot be after the end date.'))
        if start:
            clauses.append('p.paid_at >= %s')
            params.append(datetime.combine(start, time.min))
        if end:
            clauses.append('p.paid_at < %s')
            params.append(datetime.combine(end + timedelta(days=1), time.min))
        if args.get('table_number'):
            clauses.append('t.table_number = %s')
            params.append(integer(int(args['table_number']), 1, 65535))
    except (ValueError, TypeError, OverflowError) as error:
        raise APIError(public('Choose a valid table number and date range. The start cannot be after the end.')) from error
    return (' WHERE ' + ' AND '.join(clauses) if clauses else ''), params


@api.get("/reports/payments")
@transaction
def payment_history(c):
    limit, offset = page()
    where, params = payment_history_filters(request.args)
    return jsonify(data=all_rows(c, """SELECT p.*, t.table_number, o.status AS order_status,
        e.first_name, e.last_name, u.username
        FROM Payments p LEFT JOIN Orders o ON o.order_id=p.order_id
        LEFT JOIN Restaurant_Tables t ON t.table_id=o.table_id
        LEFT JOIN Employees e ON e.employee_id=p.employee_id
        LEFT JOIN Payment_Actors a ON a.payment_id=p.payment_id
        LEFT JOIN User_Accounts u ON u.user_id=a.user_id""" + where +
        " ORDER BY p.paid_at DESC,p.payment_id DESC LIMIT %s OFFSET %s", (*params,limit,offset)))


def exchange_rate_value(value):
    if isinstance(value, bool) or not isinstance(value, (str, int)):
        raise ValueError("must be an exact decimal string, not a JSON float")
    try:
        result = Decimal(str(value).strip().replace(",", "."))
    except InvalidOperation as error:
        raise ValueError("invalid decimal rate") from error
    if not result.is_finite() or result <= 0 or result > Decimal("99999999.9999") or result != result.quantize(Decimal("0.0001")):
        raise ValueError("must be a positive rate with at most four decimal places")
    return result.quantize(Decimal("0.0001"))


@api.get("/settings/exchange-rate")
@transaction
def exchange_rate(c):
    return jsonify(data=s.exchange_rate_row(c))


@api.put("/settings/exchange-rate")
@transaction
def exchange_rate_change(c):
    data = body({"units_per_usd": exchange_rate_value}, ("units_per_usd",))
    c.execute("""INSERT INTO Exchange_Rates (currency_code, units_per_usd, updated_at) VALUES ('TRY', %s, CURRENT_TIMESTAMP)
        ON DUPLICATE KEY UPDATE units_per_usd=VALUES(units_per_usd), updated_at=CURRENT_TIMESTAMP""", (data["units_per_usd"],))
    return jsonify(data=s.exchange_rate_row(c))


from .admin_dashboard import register_dashboard_routes
register_dashboard_routes(api, report_range, RECOGNIZED_ORDER)
