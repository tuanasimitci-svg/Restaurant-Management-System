"""Same-origin frontend shell; the existing REST API remains unchanged."""
from flask import Blueprint, render_template

ui = Blueprint("ui", __name__)


@ui.get("/")
@ui.get("/dashboard")
@ui.get("/customers")
@ui.get("/tables")
@ui.get("/reservations")
@ui.get("/menu")
@ui.get("/orders")
@ui.get("/payments")
@ui.get("/employees")
@ui.get("/reports")
def dashboard_shell():
    return render_template("dashboard.html")
