import os
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask
from flask.json.provider import DefaultJSONProvider
from .database_scope import validate_database_scope


class ExactJSON(DefaultJSONProvider):
    @staticmethod
    def default(value):
        if isinstance(value, Decimal):
            return format(value, ".2f")
        if isinstance(value, (datetime, date)):
            return value.isoformat()
        return DefaultJSONProvider.default(value)


def create_app(config=None):
    load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=False)
    app = Flask(__name__)
    app.json = ExactJSON(app)
    app.config.from_mapping(
        DB_HOST=os.getenv("DB_HOST", "127.0.0.1"),
        DB_PORT=int(os.getenv("DB_PORT", "3306")),
        DB_NAME=os.getenv("DB_NAME", "restaurant_management_db"),
        DB_PROFILE=os.getenv("DB_PROFILE", "local"),
        DB_USER=os.getenv("DB_USER", ""),
        DB_PASSWORD=os.getenv("DB_PASSWORD", ""),
        ALLOW_ROOT_DB=os.getenv("ALLOW_ROOT_DB", "false").lower() == "true",
        DB_CONNECT_TIMEOUT=int(os.getenv("DB_CONNECT_TIMEOUT", "5")),
        DB_LOCK_TIMEOUT=int(os.getenv("DB_LOCK_TIMEOUT", "5")),
        MENU_UPLOAD_DIR=str(Path(__file__).resolve().parent / "static" / "uploads" / "menu"),
        MENU_IMAGE_MAX_BYTES=5 * 1024 * 1024,
        API_JSON_MAX_BYTES=64 * 1024,
        MAX_CONTENT_LENGTH=5 * 1024 * 1024 + 256 * 1024,
        SECRET_KEY=os.getenv("SECRET_KEY", ""),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true",
        SESSION_LIFETIME_SECONDS=1800,
        LOGIN_IP_LIMIT=30,
    )
    if config:
        app.config.update(config)
    validate_database_scope(app.config)
    if not app.config["DB_USER"]:
        raise ValueError("Set DB_USER in backend/.env")
    if app.config["DB_USER"] == "root" and not app.config["ALLOW_ROOT_DB"]:
        raise ValueError("Root requires explicit local ALLOW_ROOT_DB=true")
    if not isinstance(app.config["SECRET_KEY"], str) or len(app.config["SECRET_KEY"]) < 32:
        raise ValueError("Set a private random SECRET_KEY (at least 32 characters) in backend/.env")
    from .errors import register_errors
    from .routes import api
    register_errors(app)
    from .auth import register_security
    register_security(app)
    app.register_blueprint(api, url_prefix="/api")
    from .ui import ui
    app.register_blueprint(ui)
    from .localization import register_localization
    register_localization(app)
    return app
