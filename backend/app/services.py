from decimal import Decimal

from pymysql.err import IntegrityError

from .db import all_rows, one
from .errors import APIError, public


def conflict(message):
    raise APIError(message, 409, "business_conflict")


def require(row, name):
    if row is None:
        raise APIError(f"{name} not found", 404, "not_found")
    return row


# Identifiers come only from server-owned constants/validated field dictionaries.
ENTITIES = {
    "customers": ("Customers", "customer_id"),
    "employees": ("Employees", "employee_id"),
    "menu-items": ("Menu_Items", "menu_item_id"),
}


# Prices and payments are stored in US dollars. Turkish screens show lira at this fixed rate,
# which a manager sets; it never changes a stored amount.
DEFAULT_TRY_RATE = Decimal("51.0000")


def exchange_rate_row(c):
    row = one(c, "SELECT currency_code, units_per_usd, updated_at FROM Exchange_Rates WHERE currency_code='TRY'")
    return row or {"currency_code": "TRY", "units_per_usd": DEFAULT_TRY_RATE, "updated_at": None}


def entity_get(c, entity, identifier, lock=False):
    table, key = ENTITIES[entity]
    return require(one(c, f"SELECT * FROM {table} WHERE {key}=%s" + (" FOR UPDATE" if lock else ""), (identifier,)), entity)


def insert(c, table, data):
    columns = list(data)
    c.execute(f"INSERT INTO {table} ({','.join(columns)}) VALUES ({','.join(['%s'] * len(columns))})", tuple(data.values()))
    return c.lastrowid


def update(c, table, key, identifier, data):
    c.execute(f"UPDATE {table} SET " + ",".join(f"{column}=%s" for column in data) + f" WHERE {key}=%s", (*data.values(), identifier))


def employee(c, identifier, roles=None):
    row = require(one(c, "SELECT * FROM Employees WHERE employee_id=%s LOCK IN SHARE MODE", (identifier,)), "Employee")
    if not row["is_active"] or (roles and row["role"] not in roles):
        conflict("Active employee with an appropriate role required")
    return row


def create_table(c, data):
    # The existing UNIQUE(table_number) constraint arbitrates concurrent INSERTs.
    try:
        identifier = insert(c, "Restaurant_Tables", data)
    except IntegrityError as error:
        if error.args and error.args[0] == 1062:
            raise APIError(public("This table number is already in use."), 409, "conflict") from error
        raise
    return one(c, "SELECT * FROM Restaurant_Tables WHERE table_id=%s", (identifier,))


def table_lock(c, identifier):
    return require(one(c, "SELECT * FROM Restaurant_Tables WHERE table_id=%s FOR UPDATE", (identifier,)), "Table")


def reservation_rules(c, data, table, exclude=0):
    if data["ends_at"] <= data["starts_at"]:
        raise APIError("ends_at must be later than starts_at")
    if not table["is_active"]:
        conflict("Table is inactive")
    if data["party_size"] > table["capacity"]:
        conflict("Party size exceeds table capacity")
    require(one(c, "SELECT customer_id FROM Customers WHERE customer_id=%s LOCK IN SHARE MODE", (data["customer_id"],)), "Customer")
    overlaps = all_rows(c, """SELECT reservation_id FROM Reservations
        WHERE table_id=%s AND status IN ('CONFIRMED','SEATED')
        AND starts_at < %s AND ends_at > %s AND reservation_id<>%s FOR UPDATE""",
        (data["table_id"], data["ends_at"], data["starts_at"], exclude))
    if overlaps:
        conflict("Reservation overlaps an active booking")


def create_reservation(c, data):
    data = dict(data)
    new_customer = data.pop("new_customer", None)
    if new_customer is not None:
        # The route owns one transaction: never commit between these INSERTs.
        data["customer_id"] = insert(c, "Customers", new_customer)
    table = table_lock(c, data["table_id"])
    reservation_rules(c, data, table)
    identifier = insert(c, "Reservations", data)
    return one(c, "SELECT * FROM Reservations WHERE reservation_id=%s", (identifier,))


def change_reservation(c, identifier, data, cancel=False):
    initial = require(one(c, "SELECT * FROM Reservations WHERE reservation_id=%s", (identifier,)), "Reservation")
    ids = sorted({initial["table_id"], data.get("table_id", initial["table_id"])})
    tables = {tid: table_lock(c, tid) for tid in ids}
    row = require(one(c, "SELECT * FROM Reservations WHERE reservation_id=%s FOR UPDATE", (identifier,)), "Reservation")
    if row["table_id"] != initial["table_id"]:
        conflict("Reservation moved concurrently; retry")
    if row["status"] != "CONFIRMED":
        conflict("Only confirmed, unfulfilled reservations can be edited or cancelled")
    if one(c, "SELECT reservation_id FROM Reservation_Orders WHERE reservation_id=%s FOR UPDATE", (identifier,)):
        conflict("Linked reservation must be managed through its order")
    if cancel:
        data = {"status": "CANCELLED"}
    else:
        merged = {**row, **data}
        reservation_rules(c, merged, tables[merged["table_id"]], identifier)
    update(c, "Reservations", "reservation_id", identifier, data)
    return one(c, "SELECT * FROM Reservations WHERE reservation_id=%s", (identifier,))


def change_table(c, identifier, data):
    row = table_lock(c, identifier)
    merged = {**row, **data}
    bookings = all_rows(c, """SELECT party_size FROM Reservations WHERE table_id=%s
        AND status IN ('CONFIRMED','SEATED') AND (ends_at > CURRENT_TIMESTAMP OR status='SEATED') FOR UPDATE""", (identifier,))
    live = all_rows(c, "SELECT order_id FROM Orders WHERE table_id=%s AND status IN ('OPEN','BILLED') FOR UPDATE", (identifier,))
    if not merged["is_active"] and (bookings or live):
        conflict("Cannot deactivate a table with active commitments")
    if any(b["party_size"] > merged["capacity"] for b in bookings) or (live and merged["capacity"] < row["capacity"]):
        conflict("Cannot reduce capacity below existing commitments")
    update(c, "Restaurant_Tables", "table_id", identifier, data)
    return one(c, "SELECT * FROM Restaurant_Tables WHERE table_id=%s", (identifier,))


def create_order(c, data):
    data = dict(data)
    reservation_id = data.pop("reservation_id", None)
    items = data.pop("items", [])
    table_id = data.get("table_id")
    if data["order_type"] == "DINE_IN":
        if table_id is None:
            raise APIError("DINE_IN requires table_id")
        table = table_lock(c, table_id)
        if not table["is_active"]:
            conflict("Table is inactive")
        if one(c, "SELECT order_id FROM Orders WHERE table_id=%s AND status IN ('OPEN','BILLED') FOR UPDATE", (table_id,)):
            conflict("Table already has a live order")
        # A seated party occupies its table even if its order was created outside this API.
        if one(c, "SELECT reservation_id FROM Reservations WHERE table_id=%s AND status='SEATED' AND reservation_id<>%s FOR UPDATE", (table_id, reservation_id or 0)):
            conflict("Table already has a seated reservation")
    elif table_id is not None or reservation_id is not None:
        raise APIError("TAKEAWAY cannot have a table or reservation")
    employee(c, data["employee_id"], ("MANAGER", "WAITER", "CASHIER"))
    if data.get("customer_id") is not None:
        require(one(c, "SELECT customer_id FROM Customers WHERE customer_id=%s LOCK IN SHARE MODE", (data["customer_id"],)), "Customer")
    if reservation_id is not None:
        booking = require(one(c, "SELECT * FROM Reservations WHERE reservation_id=%s FOR UPDATE", (reservation_id,)), "Reservation")
        if booking["status"] != "CONFIRMED" or booking["table_id"] != table_id or booking["customer_id"] != data.get("customer_id"):
            conflict("Reservation must be confirmed and match the order customer/table")
        if one(c, "SELECT order_id FROM Reservation_Orders WHERE reservation_id=%s FOR UPDATE", (reservation_id,)):
            conflict("Reservation is already fulfilled")
    identifier = insert(c, "Orders", data)
    if reservation_id is not None:
        insert(c, "Reservation_Orders", {"reservation_id": reservation_id, "order_id": identifier})
        update(c, "Reservations", "reservation_id", reservation_id, {"status": "SEATED"})
    for line in items:
        add_item(c, identifier, line)
    return order_details(c, identifier)


def order_lock(c, identifier):
    initial = require(one(c, "SELECT table_id FROM Orders WHERE order_id=%s", (identifier,)), "Order")
    if initial["table_id"] is not None:
        table_lock(c, initial["table_id"])
    row = require(one(c, "SELECT * FROM Orders WHERE order_id=%s FOR UPDATE", (identifier,)), "Order")
    if row["table_id"] != initial["table_id"]:
        conflict("Order changed concurrently; retry")
    return row


def attach_item_lines(c, rows):
    """Add a light line preview (item name and quantity, in line order) to listed orders.

    One query per listed page, so the order list no longer needs a detail request per order.
    """
    lines = {row["order_id"]: [] for row in rows}
    if lines:
        marks = ",".join(["%s"] * len(lines))
        for line in all_rows(c, f"""SELECT i.order_id, i.line_number, m.item_name, m.item_name_tr, i.quantity
            FROM Order_Items i JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id
            WHERE i.order_id IN ({marks}) ORDER BY i.order_id, i.line_number""", tuple(lines)):
            lines[line["order_id"]].append({"item_name": line["item_name"], "item_name_tr": line.get("item_name_tr"),
                                            "quantity": int(line["quantity"])})
    for row in rows:
        row["item_lines"] = lines[row["order_id"]]
    return rows


def order_details(c, identifier):
    row = require(one(c, "SELECT * FROM Orders WHERE order_id=%s", (identifier,)), "Order")
    row["items"] = all_rows(c, """SELECT i.*, m.item_name, m.item_name_tr, i.quantity*i.unit_price AS line_total
        FROM Order_Items i JOIN Menu_Items m ON m.menu_item_id=i.menu_item_id
        WHERE i.order_id=%s ORDER BY i.line_number""", (identifier,))
    row["payments"] = all_rows(c, "SELECT * FROM Payments WHERE order_id=%s ORDER BY payment_id", (identifier,))
    row["paid_amount"] = sum((p["amount"] for p in row["payments"]), Decimal("0.00"))
    row["balance_due"] = row["total_amount"] - row["paid_amount"]
    attach_payment_items(c, row)
    return row


def attach_payment_items(c, row):
    """Per line: how many were paid by item, by whom; per payment: its items.

    A payment without Payment_Items rows (every payment before migration 005, and every
    Full bill / Custom amount payment) is an unallocated amount: it lowers the balance only.
    """
    allocations = all_rows(c, """SELECT payment_id, line_number, quantity, amount FROM Payment_Items
        WHERE order_id=%s ORDER BY payment_id, line_number""", (row["order_id"],))
    payments = {p["payment_id"]: p for p in row["payments"]}
    names = {}
    ids = sorted({payments[a["payment_id"]].get("employee_id") for a in allocations} - {None})
    if ids:
        names = {e["employee_id"]: e for e in all_rows(c, "SELECT employee_id, first_name, last_name FROM Employees WHERE employee_id IN ("
                                                      + ",".join(["%s"] * len(ids)) + ")", tuple(ids))}
    by_line, by_payment = {}, {}
    for a in allocations:
        payment = payments[a["payment_id"]]
        person = names.get(payment.get("employee_id"), {})
        by_line.setdefault(a["line_number"], []).append({
            "payment_id": a["payment_id"], "method": payment.get("method"), "paid_at": payment.get("paid_at"),
            "quantity": int(a["quantity"]), "employee_first_name": person.get("first_name"),
            "employee_last_name": person.get("last_name")})
        by_payment.setdefault(a["payment_id"], []).append(
            {"line_number": a["line_number"], "quantity": int(a["quantity"]), "amount": a["amount"]})
    for item in row["items"]:
        paid = sum(p["quantity"] for p in by_line.get(item["line_number"], []))
        item["paid_quantity"] = paid
        item["remaining_quantity"] = int(item["quantity"]) - paid
        item["payments"] = by_line.get(item["line_number"], [])
    for payment in row["payments"]:
        payment["items"] = by_payment.get(payment["payment_id"], [])
    allocated = sum((a["amount"] for a in allocations), Decimal("0.00"))
    row["unallocated_paid"] = row["paid_amount"] - allocated
    return row


def item_payment_amount(c, order_id, items):
    """Lock the order lines and price the selection in exact cents (never from the client).

    Raises a conflict when a line is gone or more is selected than is left to pay.
    """
    lines = {r["line_number"]: r for r in all_rows(c, """SELECT line_number, quantity, unit_price FROM Order_Items
        WHERE order_id=%s ORDER BY line_number FOR UPDATE""", (order_id,))}
    paid = {r["line_number"]: int(r["paid"]) for r in all_rows(c, """SELECT line_number, SUM(quantity) AS paid
        FROM Payment_Items WHERE order_id=%s GROUP BY line_number""", (order_id,))}
    amount = Decimal("0.00")
    for item in items:
        line = lines.get(item["line_number"])
        if line is None:
            conflict(public("The bill changed. Select the items again."))
        if item["quantity"] > int(line["quantity"]) - paid.get(item["line_number"], 0):
            conflict(public("More items were selected than are left to pay. Select them again."))
        amount += item["quantity"] * line["unit_price"]
    return amount.quantize(Decimal("0.01")), {line: row["unit_price"] for line, row in lines.items()}


def payment_item_pairs(c, payment_id):
    return sorted((r["line_number"], int(r["quantity"])) for r in all_rows(
        c, "SELECT line_number, quantity FROM Payment_Items WHERE payment_id=%s", (payment_id,)))


def open_order(c, identifier):
    row = order_lock(c, identifier)
    if row["status"] != "OPEN":
        conflict("Only OPEN orders accept item changes")
    if all_rows(c, "SELECT payment_id FROM Payments WHERE order_id=%s FOR UPDATE", (identifier,)):
        conflict(public("Orders with payments cannot be changed."))
    return row


def replace_order_items(c, identifier, data):
    """Apply a complete line edit atomically under the existing parent order lock.

    Existing prices/identities are never rewritten; new prices are captured by
    the INSERT trigger. The caller's snapshot prevents silently lost edits.
    """
    open_order(c, identifier)
    current = all_rows(c, "SELECT line_number, quantity, menu_item_id, unit_price FROM Order_Items WHERE order_id=%s FOR UPDATE", (identifier,))
    actual = {r["line_number"]: (r["quantity"], r["menu_item_id"], r["unit_price"]) for r in current}
    expected = {r["line_number"]: (r["quantity"], r["menu_item_id"], r["unit_price"]) for r in data["expected_items"]}
    desired = {r["line_number"]: r["quantity"] for r in data["items"]}
    if actual != expected or set(desired) != set(actual):
        conflict(public("The order was changed elsewhere. Close and reopen the window."))
    for line, quantity in desired.items():
        if quantity == 0:
            c.execute("DELETE FROM Order_Items WHERE order_id=%s AND line_number=%s", (identifier, line))
        elif quantity != actual[line][0]:
            c.execute("UPDATE Order_Items SET quantity=%s WHERE order_id=%s AND line_number=%s", (quantity, identifier, line))
    for item in data["additions"]:
        add_item(c, identifier, item)
    return order_details(c, identifier)


def add_item(c, identifier, data):
    open_order(c, identifier)
    maximum = one(c, "SELECT COALESCE(MAX(line_number),0) AS n FROM Order_Items WHERE order_id=%s", (identifier,))["n"]
    if maximum >= 65535:
        conflict("Order line limit reached")
    insert(c, "Order_Items", {"order_id": identifier, "line_number": maximum + 1, **data})
    return order_details(c, identifier)


def change_item(c, identifier, line, data=None):
    open_order(c, identifier)
    require(one(c, "SELECT line_number FROM Order_Items WHERE order_id=%s AND line_number=%s FOR UPDATE", (identifier, line)), "Order item")
    if data is None:
        c.execute("DELETE FROM Order_Items WHERE order_id=%s AND line_number=%s", (identifier, line))
    else:
        c.execute("UPDATE Order_Items SET quantity=%s WHERE order_id=%s AND line_number=%s", (data["quantity"], identifier, line))
    return order_details(c, identifier)


def transition_order(c, identifier, action):
    row = order_lock(c, identifier)
    if action == "bill":
        if row["status"] != "OPEN":
            conflict("Only OPEN orders can be billed")
        audit = one(c, "SELECT * FROM v_order_total_audit WHERE order_id=%s", (identifier,))
        if row["total_amount"] <= 0 or audit["difference"] != 0:
            conflict("Billing requires items and a reconciled total")
        c.execute("UPDATE Orders SET status='BILLED' WHERE order_id=%s", (identifier,))
    else:
        if row["status"] not in ("OPEN", "BILLED"):
            conflict("Terminal orders cannot be cancelled")
        if all_rows(c, "SELECT payment_id FROM Payments WHERE order_id=%s FOR UPDATE", (identifier,)):
            conflict("Paid orders require a refund workflow; cancellation is prohibited")
        c.execute("UPDATE Orders SET status='CANCELLED' WHERE order_id=%s", (identifier,))
        c.execute("""UPDATE Reservations r JOIN Reservation_Orders x ON x.reservation_id=r.reservation_id
            SET r.status='CANCELLED' WHERE x.order_id=%s""", (identifier,))
    return order_details(c, identifier)


def record_payment(c, data):
    data = dict(data)
    items = data.pop("items", None)
    missing = object()
    expected_table_id = data.pop("expected_table_id", missing)
    row = order_lock(c, data["order_id"])
    if expected_table_id is not missing and row["table_id"] != expected_table_id:
        conflict(public("The order does not match the selected table. Select the current bill again."))
    existing = one(c, "SELECT * FROM Payments WHERE payment_reference=%s FOR UPDATE", (data["payment_reference"],))
    if existing:
        # A replay must repeat the same items too; a lost response never records a second payment.
        if all(existing[key] == data[key] for key in ("order_id", "employee_id", "amount", "method")) and \
                payment_item_pairs(c, existing["payment_id"]) == sorted((i["line_number"], i["quantity"]) for i in items or ()):
            return existing, False
        conflict("Payment reference was used with a different payload")
    if row["status"] != "BILLED":
        conflict("Payments require a BILLED order")
    employee(c, data["employee_id"], ("MANAGER", "WAITER", "CASHIER"))
    payments = all_rows(c, "SELECT amount FROM Payments WHERE order_id=%s FOR UPDATE", (data["order_id"],))
    paid = sum((p["amount"] for p in payments), Decimal("0.00"))
    prices = {}
    if items:
        # The server prices the items; a different client amount means the screen was stale.
        priced, prices = item_payment_amount(c, data["order_id"], items)
        if data["amount"] != priced:
            conflict(public("The selected items changed. Select them again."))
        if data["amount"] > row["total_amount"] - paid:
            # Only possible after amount payments: those lower the balance but no line.
            conflict(public("The selected items cost more than the remaining balance. Pay the rest with Custom amount."))
    if data["amount"] > row["total_amount"] - paid:
        conflict("Payment exceeds the outstanding balance")
    identifier = insert(c, "Payments", data)
    for item in items or ():
        # The BEFORE INSERT trigger re-checks every rule; the order is still BILLED here.
        insert(c, "Payment_Items", {"payment_id": identifier, "order_id": data["order_id"], "line_number": item["line_number"],
                                    "quantity": item["quantity"], "amount": item["quantity"] * prices[item["line_number"]]})
    if paid + data["amount"] == row["total_amount"]:
        c.execute("UPDATE Orders SET status='CLOSED', closed_at=CURRENT_TIMESTAMP WHERE order_id=%s", (data["order_id"],))
        c.execute("""UPDATE Reservations r JOIN Reservation_Orders x ON x.reservation_id=r.reservation_id
            SET r.status='COMPLETED' WHERE x.order_id=%s""", (data["order_id"],))
    return one(c, "SELECT * FROM Payments WHERE payment_id=%s", (identifier,)), True
