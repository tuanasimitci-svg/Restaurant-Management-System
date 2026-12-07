"""Focused design consistency checks; does not parse or execute MySQL SQL."""

from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
SQL = (ROOT / "database/schema.sql").read_text(encoding="utf-8")
EXECUTABLE_SQL = re.sub(r"--[^\n]*", "", SQL)
EXPECTED_TABLES = {
    "Customers", "Restaurant_Tables", "Reservations", "Menu_Items",
    "Orders", "Order_Items", "Employees", "Payments", "Reservation_Orders", "Exchange_Rates", "Payment_Items",
}
EXPECTED_VIEWS = {"v_order_balances", "v_daily_sales", "v_order_total_audit"}
EXPECTED_TRIGGERS = {
    "bi_orders_initialize_total", "bi_order_items_validate",
    "bu_order_items_validate", "bd_order_items_validate",
    "ai_order_items_total", "au_order_items_total", "ad_order_items_total",
    "bi_payment_items_validate", "bu_payment_items_validate",
}


def require(condition, message):
    if not condition:
        raise AssertionError(message)


blocks = list(re.finditer(r"CREATE TABLE (\w+)\s*\((.*?)\) ENGINE=InnoDB;", SQL, re.S))
names = [block[1] for block in blocks]
require(set(names) == EXPECTED_TABLES and len(names) == 11, "Unexpected table set")
tables = {}
for block in blocks:
    name, body = block[1], block[2]
    # Use an explicit line-based match so type-ending parentheses need no word boundary.
    columns = {}
    for line in body.splitlines():
        match = re.match(r"  (\w+) ((?:BIGINT|SMALLINT) UNSIGNED|DECIMAL\(\d+,\d+\)|VARCHAR\(\d+\)|CHAR\(\d+\)|DATETIME|DATE|BOOLEAN) ", line)
        if match:
            columns[match[1]] = match[2]
    require(columns, f"No columns found in {name}")
    pk = re.search(r"PRIMARY KEY \(([^)]+)\)", body)
    require(pk is not None, f"Missing PK: {name}")
    for column in pk[1].replace(" ", "").split(","):
        require(column in columns, f"Unknown PK column {name}.{column}")
        require(re.search(rf"^  {column} .* NOT NULL", body, re.M), f"Nullable PK {name}.{column}")
    tables[name] = (body, columns)

fk_count = 0
for child, (body, columns) in tables.items():
    for column, parent, parent_column in re.findall(
        r"FOREIGN KEY \((\w+)\) REFERENCES (\w+)\((\w+)\) ON DELETE RESTRICT ON UPDATE RESTRICT", body
    ):
        fk_count += 1
        require(parent in tables, f"Missing parent {parent}")
        require(names.index(parent) < names.index(child), f"FK creation order: {child}->{parent}")
        require(column in columns and parent_column in tables[parent][1], f"Missing FK column in {child}")
        require(columns[column] == tables[parent][1][parent_column], f"FK type mismatch {child}.{column}")
        require(re.search(rf"PRIMARY KEY \({parent_column}\)", tables[parent][0]), f"Non-PK FK target: {parent}")
require(fk_count == 12, f"Expected 12 single-column FK definitions, found {fk_count}")
# Payment_Items points at one order line through the composite Order_Items key.
require(re.search(r"FOREIGN KEY \(order_id, line_number\) REFERENCES Order_Items\(order_id, line_number\) ON DELETE RESTRICT ON UPDATE RESTRICT",
                  tables["Payment_Items"][0]) is not None, "Payment_Items must reference Order_Items(order_id, line_number)")
require(re.search(r"PRIMARY KEY \(order_id, line_number\)", tables["Order_Items"][0]), "Order_Items composite key changed")
require(tables["Payment_Items"][1]["line_number"] == tables["Order_Items"][1]["line_number"], "Payment_Items.line_number type mismatch")
require(tables["Payment_Items"][1]["amount"] == tables["Payments"][1]["amount"], "Payment_Items.amount type mismatch")

constraints = re.findall(r"CONSTRAINT (\w+)", SQL)
require(len(constraints) == len(set(constraints)), "Duplicate constraint name")
require(set(re.findall(r"CREATE SQL SECURITY INVOKER VIEW (\w+)", SQL)) == EXPECTED_VIEWS, "View set mismatch")
require(set(re.findall(r"CREATE TRIGGER (\w+)", SQL)) == EXPECTED_TRIGGERS, "Trigger set mismatch")
require(SQL.count("END$$") == 9, "Trigger body terminators mismatch")
require(SQL.count("DELIMITER $$") == 1 and SQL.count("DELIMITER ;") == 1, "Delimiter mismatch")
require(not re.search(r"ON DELETE CASCADE|FOREIGN_KEY_CHECKS\s*=\s*0|\bTRUNCATE\b|\bDROP (?:TABLE|DATABASE)\b", EXECUTABLE_SQL, re.I), "Unexpected destructive/bypass SQL")

diagram = (ROOT / "docs/diagrams/ER_DIAGRAM.md").read_text(encoding="utf-8")
for name, (_, columns) in tables.items():
    entity = re.search(rf"    {name} \{{(.*?)\n    \}}", diagram, re.S)
    require(entity, f"Missing ER entity {name}")
    diagram_columns = set(re.findall(r"^      \w+ (\w+)", entity[1], re.M))
    require(diagram_columns == set(columns), f"ER columns differ for {name}")
require("line_total" not in tables["Order_Items"][1], "Persisted line_total undermines normalization model")
require("reservation_id" not in tables["Orders"][1], "Reservation attributes must remain separate")
require(tables["Menu_Items"][1].get("image_path") == "VARCHAR(255)", "Menu_Items.image_path must be VARCHAR(255)")
require(re.search(r"^  image_path VARCHAR\(255\) NULL", tables["Menu_Items"][0], re.M) is not None,
        "Menu_Items.image_path must be nullable")
require(re.search(r"^  item_name_tr VARCHAR\(120\) NULL,", tables["Menu_Items"][0], re.M) is not None,
        "Menu_Items.item_name_tr must be a nullable VARCHAR(120)")

for relative in (
    "README.md", "PROJECT_REQUIREMENTS.md", "DATABASE_DESIGN.md",
    "docs/REFERENCE_REVIEW.md", "docs/RELATIONAL_SCHEMA.md",
    "docs/diagrams/EER_DIAGRAM.md", "tests/TEST_PLAN.md", "tests/sql/schema_smoke.sql",
):
    require((ROOT / relative).is_file(), f"Missing deliverable {relative}")

print("PASS: 11 InnoDB tables; PKs and 13 ordered, type-compatible FKs (one composite)")
print(f"PASS: {len(constraints)} uniquely named constraints; 3 views; 9 trigger definitions")
print("PASS: ER entities/columns match SQL; required design/test files present")
print("LIMITATION: structural inspection only; MySQL syntax/runtime/concurrency not tested")
