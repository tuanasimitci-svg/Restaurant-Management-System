"""Provision/restart ONLY an owned, separate loopback development instance.

Run from a normal local terminal. No tailnet files are loaded. Existing or partial
schemas are never reseeded. Secrets are generated and saved privately, not printed.
"""
import argparse
import configparser
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import time

import pymysql
from werkzeug.security import generate_password_hash
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from tools.install_baseline import install
from tools.run_local import local_config

ROOT=Path(__file__).resolve().parents[1]
PORT=13417
MARKER='.turquoise-nisan-local-dev'


def private_directory(path):
    path=path.resolve()
    if path==ROOT or ROOT in path.parents or any((p/'.git').exists() for p in [path,*path.parents]):
        raise ValueError('Private data must be outside Git')
    path.mkdir(parents=True,exist_ok=True)
    if os.name=='nt':
        identity=subprocess.check_output(['whoami'],text=True).strip()
        subprocess.run(['icacls',str(path),'/inheritance:r','/grant:r',identity+':(OI)(CI)F'],check=True,stdout=subprocess.DEVNULL)
    else:path.chmod(0o700)
    return path


def bootstrap(mysql_bin, private, env_path, initialize=False):
    private=private_directory(private)
    data=private/'data'
    if env_path.exists():
        cfg=local_config(env_path)
        if int(cfg['DB_PORT'])!=PORT or Path(cfg['LOCAL_DB_DATA_DIR']).resolve()!=data.resolve():
            raise ValueError('Existing environment belongs to a different instance')
    if data.exists():
        if not (data/MARKER).is_file():
            raise ValueError('Unmarked existing data directory: refused')
    else:
        if not initialize:raise ValueError('Fresh data directory needs explicit --initialize')
        subprocess.run([str(mysql_bin/'mysql_install_db.exe'),f'--datadir={data}',f'--port={PORT}','--silent'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        (data/MARKER).write_text('Owned isolated TURQUOISE development instance; never system/shared data.\n')
    try:
        with socket.create_connection(('127.0.0.1',PORT),timeout=1):pass
    except OSError:
        # This is only our marked data directory. No service registration/policy changes.
        command=[str(mysql_bin/'mysqld.exe'),'--no-defaults',f'--basedir={mysql_bin.parent}',f'--datadir={data}',f'--port={PORT}','--bind-address=127.0.0.1','--skip-name-resolve']
        with (private/'mariadb.log').open('ab') as log:
            subprocess.Popen(command,stdout=log,stderr=log,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        for _ in range(30):
            try:
                with socket.create_connection(('127.0.0.1',PORT),timeout=1):break
            except OSError:time.sleep(0.5)
        else:raise RuntimeError('Owned local server could not start; inspect private mariadb.log')
    admin_file=private/'admin-client.ini'
    if env_path.exists():
        cfg=local_config(env_path)
        credentials=dict(user=cfg['DB_USER'],password=cfg['DB_PASSWORD'],database=cfg['DB_NAME'])
    elif admin_file.exists():
        parsed=configparser.ConfigParser(interpolation=None);parsed.read(admin_file,encoding='utf-8')
        credentials=dict(user=parsed['client']['user'],password=parsed['client']['password'])
    else:credentials=dict(user='root',password='')
    c=pymysql.connect(host='127.0.0.1',port=PORT,**credentials,cursorclass=pymysql.cursors.DictCursor,connect_timeout=3,read_timeout=20)
    try:
        with c.cursor() as q:
            q.execute('SELECT @@port AS port,@@datadir AS datadir')
            row=q.fetchone()
            if row['port']!=PORT or Path(row['datadir']).resolve()!=data.resolve():
                raise ValueError('Server identity mismatch: no setup writes allowed')
        print('Verified isolated loopback server and owned data directory')
        if env_path.exists():
            print('Existing private local environment preserved; no provisioning repeated')
            return
        print('Fresh-install preflight:',install(c,'mariadb'))
        install(c,'mariadb',True,'restaurant_management_db')
        runtime=secrets.token_urlsafe(32);admin=secrets.token_urlsafe(32);web=secrets.token_urlsafe(20)
        # Persist recovery credentials before changing root. Failures stop; never reseed.
        admin_file.write_text(f'[client]\nhost=127.0.0.1\nport={PORT}\nuser=root\npassword={admin}\n',encoding='utf-8')
        with c.cursor() as q:
            q.execute("CREATE USER 'turquoise_local'@'127.0.0.1' IDENTIFIED BY %s",(runtime,))
            q.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON restaurant_management_db.* TO 'turquoise_local'@'127.0.0.1'")
            q.execute("ALTER USER 'root'@'localhost' IDENTIFIED BY %s",(admin,))
            q.execute("INSERT INTO User_Accounts (username,password_hash,account_role,employee_id,is_active,must_change_password) VALUES (%s,%s,'ADMIN',NULL,1,0)",('local_admin',generate_password_hash(web,method='scrypt')))
        c.commit()
        # Keep environment outside existing backend/.env; never modify tailnet.
        content=f'DB_HOST=127.0.0.1\nDB_PORT={PORT}\nDB_NAME=restaurant_management_db\nDB_USER=turquoise_local\nDB_PASSWORD={runtime}\nSECRET_KEY={secrets.token_urlsafe(48)}\nLOCAL_DB_DATA_DIR={data}\nFLASK_PORT=5002\n'
        with env_path.open('x',encoding='utf-8') as f:f.write(content)
        if os.name=='nt':
            identity=subprocess.check_output(['whoami'],text=True).strip()
            subprocess.run(['icacls',str(env_path),'/inheritance:r','/grant:r',identity+':F'],check=True,stdout=subprocess.DEVNULL)
        else:env_path.chmod(0o600)
        (private/'web-login.txt').write_text(f'Local synthetic account only\nUsername: local_admin\nPassword: {web}\n',encoding='utf-8')
        print('Fresh local setup complete. Login credentials: private web-login.txt (not printed).')
    finally:c.rollback();c.close()


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--mysql-bin',type=Path,required=True)
    p.add_argument('--private-dir',type=Path,required=True)
    p.add_argument('--env-file',type=Path,default=ROOT/'backend/.env.local')
    p.add_argument('--initialize',action='store_true')
    a=p.parse_args()
    try:bootstrap(a.mysql_bin.resolve(),a.private_dir,a.env_file.resolve(),a.initialize)
    except Exception as error:
        raise SystemExit('Local setup stopped ('+type(error).__name__+'). No shared fallback or destructive retry. Check the owned instance privately.')


if __name__=='__main__':main()
