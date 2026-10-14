"""Turkish role-based pages; API permissions are independently enforced."""
from flask import Blueprint, redirect, render_template, request, session
from .auth import csrf_token, identity, resolve_account
from .db import transaction
from .errors import APIError

ui = Blueprint("ui", __name__)
ADMIN_PAGES = {"dashboard", "customers", "menu", "employees", "reports"}
PAGE_LABELS = [("dashboard", "Genel Bakış"), ("reports", "Satış Raporları"),
               ("menu", "Menü Yönetimi"), ("employees", "Çalışan Yönetimi"),
               ("tables", "Masalar"), ("reservations", "Rezervasyonlar"),
               ("orders", "Siparişler"), ("payments", "Ödemeler")]

@ui.get("/login")
def login_page():
    return render_template("login.html", csrf=csrf_token())

@ui.get('/change-password')
def password_page():
    if not session.get('user_id'):
        return redirect('/login')
    return authenticated_password_page()

@transaction
def authenticated_password_page(c):
    try:
        resolve_account(c)
    except APIError:
        return redirect('/login')
    return render_template('change_password.html', csrf=csrf_token())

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
    if not session.get("user_id"):
        return redirect("/login")
    return authenticated_shell()

@transaction
def authenticated_shell(c):
    try:
        account = resolve_account(c)
    except APIError as error:
        if error.status == 401:
            return redirect("/login")
        return render_template("forbidden.html"), error.status
    page = request.path.strip("/")
    if account.get('must_change_password'):
        return redirect('/change-password')
    if not page:
        return redirect("/dashboard" if account["account_role"] == "ADMIN" else "/tables")
    if account["account_role"] == "STAFF" and page in ADMIN_PAGES:
        return render_template("forbidden.html"), 403
    navigation = PAGE_LABELS if account["account_role"] == "ADMIN" else [p for p in PAGE_LABELS if p[0] in ("tables", "orders", "reservations", "payments")]
    return render_template("dashboard.html", user=identity(), navigation=navigation, csrf=csrf_token())
