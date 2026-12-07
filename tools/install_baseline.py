"""Local fresh-install tool. No existing-database upgrade, reset or .env fallback."""
import argparse
import configparser
import json
from pathlib import Path
import re
import sys

import pymysql

ROOT = Path(__file__).resolve().parents[1]
DATABASE = 'restaurant_management_db'


class InstallRefused(RuntimeError):
    pass


def settings(path):
    cfg = configparser.ConfigParser(interpolation=None)
    if not cfg.read(path) or not cfg.has_section('client'):
        raise InstallRefused('A private [client] configuration is required; no .env fallback')
    section = cfg['client']
    host, port = section.get('host', '127.0.0.1'), section.getint('port', 3306)
    if host not in ('127.0.0.1', 'localhost', '::1') or port == 3308:
        raise InstallRefused('Local fresh installs only; recovered port 3308 and remote hosts are forbidden')
    return dict(host=host, port=port, user=section['user'], password=section.get('password', ''),
                charset='utf8mb4', cursorclass=pymysql.cursors.DictCursor,
                connect_timeout=5, read_timeout=30, autocommit=False)


def check_version(version, engine):
    if engine == 'mariadb':
        # 10.4 is the recorded team version; 10.11 LTS (what Homebrew installs today) passes the same
        # fresh install and verify(). 11.x changes defaults and has not been checked, so it is refused.
        m = re.match(r'(\d+)\.(\d+)\.(\d+)', version)
        valid = bool(m and 'MariaDB' in version and int(m[1]) == 10 and 4 <= int(m[2]) <= 11)
    else:
        m = re.match(r'(\d+)\.(\d+)\.(\d+)', version)
        valid = bool(m and 'MariaDB' not in version and int(m[1]) == 8 and tuple(map(int, m.groups())) >= (8, 0, 16))
    if not valid:
        raise InstallRefused('Server version does not match the selected engine')


def execute_script(connection, text):
    """Execute reviewed repository SQL only; refuse database redirection."""
    delimiter, buffer = ';', ''
    for line in text.splitlines():
        if not line.strip() or line.strip().startswith('--'):
            continue
        if line.strip().upper().startswith('DELIMITER '):
            if buffer.strip():
                raise InstallRefused('Unfinished SQL block')
            delimiter = line.strip().split()[1]
            continue
        buffer += line + '\n'
        if buffer.rstrip().endswith(delimiter):
            sql, buffer = buffer.rstrip()[:-len(delimiter)].strip(), ''
            if re.match(r'(?i)^(USE\b|(?:CREATE|DROP)\s+DATABASE\b)', sql):
                raise InstallRefused('SQL database redirection is forbidden')
            with connection.cursor() as q:
                q.execute('SELECT DATABASE() AS db')
                if q.fetchone()['db'] != DATABASE:
                    raise InstallRefused('Database scope mismatch')
                q.execute(sql)
                while q.nextset():
                    pass
    if buffer.strip():
        raise InstallRefused('Incomplete SQL statement')


def script(relative):
    text = (ROOT / relative).read_text(encoding='utf-8-sig')
    return re.sub(r'(?m)^USE restaurant_management_db;\s*$', '', text)


def verify(connection):
    with connection.cursor() as q:
        def count(sql):
            q.execute(sql)
            return q.fetchone()['n']
        tables = count("SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")
        views = count('SELECT COUNT(*) n FROM information_schema.VIEWS WHERE TABLE_SCHEMA=DATABASE()')
        triggers = count('SELECT COUNT(*) n FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()')
        fks = count('SELECT COUNT(*) n FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()')
        checks = count('SELECT COUNT(*) n FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_TYPE=\'CHECK\'')
        q.execute("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")
        names = [row['TABLE_NAME'] for row in q.fetchall()]
        records = 0
        for name in names:
            if not name.replace('_', '').isalnum():
                raise InstallRefused('Unexpected table identifier')
            records += count('SELECT COUNT(*) n FROM `' + name + '`')
        image_plan = json.loads((ROOT/'database/baseline/menu_image_mapping.json').read_text(encoding='utf-8'))
        mapping, placeholders = image_plan['approved_mapping'], image_plan['placeholder_codes']
        q.execute('SELECT item_code,image_path FROM Menu_Items')
        actual = {row['item_code']: row['image_path'] for row in q.fetchall()}
        if any(actual.get(code) != path for code, path in mapping.items()) or any(actual.get(code) is not None for code in placeholders):
            raise InstallRefused('Demo image mapping mismatch')
        if count('SELECT COUNT(*) n FROM User_Accounts') or count('SELECT COUNT(*) n FROM Payment_Actors'):
            raise InstallRefused('Accounts must not be seeded')
        if count('SELECT COUNT(*) n FROM v_order_total_audit WHERE difference<>0'):
            raise InstallRefused('Order-total audit failed')
        result = dict(tables=tables, records=records, views=views, triggers=triggers,
                      foreign_keys=fks, check_constraints=checks, mapped_images=len(mapping), accounts=0)
        if (tables, records, views, triggers, fks, checks) != (13,78,3,9,16,44):
            raise InstallRefused('Fresh baseline structure/count mismatch')
        return result


def install(connection, engine, apply=False, confirmation=None):
    with connection.cursor() as q:
        q.execute("SELECT GET_LOCK('turquoise_baseline_fresh_install',0) AS acquired")
        if q.fetchone()['acquired'] != 1:
            raise InstallRefused('Another installer is running')
    try:
        with connection.cursor() as q:
            q.execute('SELECT VERSION() AS version')
            check_version(q.fetchone()['version'], engine)
            q.execute('SELECT COUNT(*) AS n FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=%s', (DATABASE,))
            if q.fetchone()['n']:
                raise InstallRefused('Database already exists: no seed, migration, reset or upgrade performed')
        if not apply:
            return {'status': 'CHECK_ONLY', 'database_absent': True, 'writes': 0}
        if confirmation != DATABASE:
            raise InstallRefused('Exact --confirm-fresh restaurant_management_db is required')
        base = script('database/schema_mariadb.sql' if engine == 'mariadb' else 'database/schema.sql')
        base, replacements = re.subn(r'CREATE DATABASE restaurant_management_db\s+CHARACTER SET utf8mb4 COLLATE [a-zA-Z0-9_]+;', '', base)
        if replacements != 1:
            raise InstallRefused('Unexpected base schema header; nothing created')
        with connection.cursor() as q:
            # Deliberately no IF NOT EXISTS: an external race must fail, never reuse.
            q.execute('CREATE DATABASE restaurant_management_db CHARACTER SET utf8mb4 COLLATE ' + ('utf8mb4_unicode_ci' if engine == 'mariadb' else 'utf8mb4_0900_ai_ci'))
        connection.select_db(DATABASE)
        execute_script(connection, base)
        execute_script(connection, script('database/baseline/seed_demo.sql'))
        execute_script(connection, script('database/migrations/001_user_accounts_payment_actors.sql'))
        execute_script(connection, script('database/migrations/002_required_password_change.sql'))
        # Current base schemas already include 003, 004 (Turkish names, exchange rate) and 005 (item payments); never run them here.
        result = verify(connection)
        connection.commit()
        return result
    except Exception:
        connection.rollback()
        # DDL may have committed: never DROP, reset, retry or continue automatically.
        raise
    finally:
        with connection.cursor() as q:
            q.execute("SELECT RELEASE_LOCK('turquoise_baseline_fresh_install')")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--engine', choices=('mariadb','mysql8'), required=True)
    p.add_argument('--client-config', type=Path, required=True)
    p.add_argument('--apply', action='store_true')
    p.add_argument('--confirm-fresh')
    a = p.parse_args()
    try:
        config = settings(a.client_config)
        with pymysql.connect(**config) as c:
            print(json.dumps(install(c, a.engine, a.apply, a.confirm_fresh)))
    except InstallRefused as e:
        raise SystemExit(str(e))
    except Exception as e:
        raise SystemExit('Install failed ('+type(e).__name__+'). Stop and inspect locally; DDL may be partial. No cleanup/reset attempted.')


if __name__ == '__main__':
    main()
