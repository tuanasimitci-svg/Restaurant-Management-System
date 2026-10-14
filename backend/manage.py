"""Local interactive provisioning; passwords never accepted as arguments."""
import secrets
from pathlib import Path
import click
from werkzeug.security import generate_password_hash
from app import create_app
from app.auth import username
from app.db import connect, one

@click.group()
def cli():
    pass

@cli.command("generate-secret")
def generate_secret():
    path = Path(__file__).resolve().parent / ".env"
    if not path.exists():
        raise click.ClickException("Create your private backend/.env from the example first.")
    lines = path.read_text(encoding="utf-8").splitlines()
    if any(line.startswith("SECRET_KEY=") and line.partition("=")[2].strip() for line in lines):
        click.echo("Existing local secret retained.")
        return
    lines = [line for line in lines if not line.startswith("SECRET_KEY=")]
    lines.append("SECRET_KEY=" + secrets.token_urlsafe(48))
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    click.echo("Random secret saved only to ignored backend/.env; value not displayed.")

@cli.command("create-account")
@click.option("--username", "name", prompt=True)
@click.option("--role", type=click.Choice(["ADMIN", "STAFF"]), prompt=True)
@click.option("--employee-id", type=click.IntRange(min=1), default=None)
def create_account(name, role, employee_id):
    try:
        name = username(name)
    except ValueError as error:
        raise click.ClickException(str(error)) from None
    password = click.prompt("Password (12–256 characters)", hide_input=True, confirmation_prompt=True)
    if not 12 <= len(password) <= 256:
        raise click.ClickException("Password length must be 12–256 characters.")
    hashed = generate_password_hash(password, method="scrypt")
    with create_app().app_context():
        conn = connect()
        try:
            with conn.cursor() as c:
                if role == "STAFF" and employee_id is None:
                    raise click.ClickException("STAFF requires an active WAITER/CASHIER employee ID.")
                if employee_id is not None:
                    employee = one(c, "SELECT role,is_active FROM Employees WHERE employee_id=%s LOCK IN SHARE MODE", (employee_id,))
                    allowed = ("WAITER", "CASHIER") if role == "STAFF" else ("MANAGER",)
                    if not employee or not employee["is_active"] or employee["role"] not in allowed:
                        raise click.ClickException("Employee is inactive or incompatible with the account role.")
                c.execute("INSERT INTO User_Accounts (username,password_hash,account_role,employee_id,must_change_password) VALUES (%s,%s,%s,%s,%s)", (name, hashed, role, employee_id, int(role == "STAFF")))
            conn.commit()
        except click.ClickException:
            conn.rollback()
            raise
        except Exception:
            conn.rollback()
            raise click.ClickException("Account creation failed; check migration, unique username/employee and local connection.") from None
        finally:
            conn.close()
    click.echo("Account created. Password/hash not displayed.")

@cli.command("reset-password")
@click.option("--username", "name", prompt=True)
def reset_password(name):
    name = username(name)
    password = click.prompt("New password (12–256 characters)", hide_input=True, confirmation_prompt=True)
    if not 12 <= len(password) <= 256:
        raise click.ClickException("Password length must be 12–256 characters.")
    with create_app().app_context():
        conn = connect()
        try:
            with conn.cursor() as c:
                row = one(c, "SELECT user_id,account_role FROM User_Accounts WHERE username=%s FOR UPDATE", (name,))
                if not row:
                    raise click.ClickException("Account not found.")
                c.execute("UPDATE User_Accounts SET password_hash=%s,must_change_password=%s,session_version=session_version+1,failed_login_attempts=0,locked_until=NULL WHERE user_id=%s", (generate_password_hash(password, method="scrypt"), int(row["account_role"] == "STAFF"), row["user_id"]))
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    click.echo("Password reset; all account sessions revoked.")

if __name__ == "__main__":
    cli()
