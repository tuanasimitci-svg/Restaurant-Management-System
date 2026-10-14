import time
from functools import wraps

import pymysql
from flask import current_app

SQL_MODE = "STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION"


def connect():
    cfg = current_app.config
    if cfg["DB_NAME"] != "restaurant_management_db":
        raise ValueError("Database scope violation")
    factory = cfg.get("TEST_CONNECTION_FACTORY")
    if factory:
        if not current_app.testing:
            raise RuntimeError("Test connection injection requires TESTING")
        return factory()
    connection = pymysql.connect(
        host=cfg["DB_HOST"], port=cfg["DB_PORT"], user=cfg["DB_USER"],
        password=cfg["DB_PASSWORD"], database=cfg["DB_NAME"], charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor, autocommit=False,
        connect_timeout=cfg["DB_CONNECT_TIMEOUT"], read_timeout=15, write_timeout=15,
    )
    try:
        with connection.cursor() as cursor:
            cursor.execute("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED")
            cursor.execute("SET SESSION sql_mode = %s", (SQL_MODE,))
            cursor.execute("SET SESSION time_zone = '+03:00'")
            cursor.execute("SET SESSION innodb_lock_wait_timeout = %s", (cfg["DB_LOCK_TIMEOUT"],))
            cursor.execute("SELECT DATABASE() AS db")
            if cursor.fetchone()["db"] != "restaurant_management_db":
                raise ValueError("Unexpected database")
        return connection
    except Exception:
        connection.close()
        raise


def transaction(function):
    """One complete request transaction; retry only deadlocks/lock timeouts."""
    @wraps(function)
    def wrapped(*args, **kwargs):
        for attempt in range(3):
            connection = connect()
            try:
                connection.begin()
                with connection.cursor() as cursor:
                    from .auth import authorize
                    authorize(cursor)
                    result = function(cursor, *args, **kwargs)
                connection.commit()
                return result
            except pymysql.OperationalError as error:
                connection.rollback()
                if error.args[0] not in (1205, 1213) or attempt == 2:
                    raise
            except Exception:
                connection.rollback()
                raise
            finally:
                connection.close()
            time.sleep(0.03 * (attempt + 1))
    return wrapped


def one(cursor, sql, params=()):
    cursor.execute(sql, params)
    return cursor.fetchone()


def all_rows(cursor, sql, params=()):
    cursor.execute(sql, params)
    return cursor.fetchall()
