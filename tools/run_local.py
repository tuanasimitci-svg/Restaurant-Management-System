"""Local development launcher. Never loads tailnet configuration."""
import argparse
from pathlib import Path
import sys
from dotenv import dotenv_values

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))


def local_config(path):
    cfg=dotenv_values(path)
    if cfg.get('DB_HOST')!='127.0.0.1' or cfg.get('DB_NAME')!='restaurant_management_db':
        raise ValueError('Explicit loopback development configuration required')
    port=int(cfg['DB_PORT'])
    if port in (3306,3308,3316,13316) or not 1024 <= port <= 65535:
        raise ValueError('Use a separate development port, not an existing or shared server')
    if not cfg.get('DB_USER') or cfg['DB_USER']=='root' or not cfg.get('DB_PASSWORD') or len(cfg.get('SECRET_KEY',''))<32:
        raise ValueError('Private non-root local credentials required')
    if not cfg.get('LOCAL_DB_DATA_DIR'):
        raise ValueError('Expected local data directory required')
    return cfg


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--env-file',type=Path,required=True)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    try:
        cfg=local_config(args.env_file)
        from app import create_app
        from app.db import connect
        app=create_app(dict(DB_PROFILE='local',DB_HOST='127.0.0.1',DB_PORT=int(cfg['DB_PORT']),DB_NAME=cfg['DB_NAME'],
                            DB_USER=cfg['DB_USER'],DB_PASSWORD=cfg['DB_PASSWORD'],SECRET_KEY=cfg['SECRET_KEY'],ALLOW_ROOT_DB=False))
        with app.app_context():
            c=connect()
            try:
                with c.cursor() as q:
                    q.execute('SELECT @@port AS port,@@datadir AS datadir,DATABASE() AS db')
                    row=q.fetchone()
                    if row['port']!=int(cfg['DB_PORT']) or Path(row['datadir']).resolve()!=Path(cfg['LOCAL_DB_DATA_DIR']).resolve() or row['db']!=cfg['DB_NAME']:
                        raise ValueError('Local instance identity mismatch')
            finally:c.rollback();c.close()
        print('Verified separate loopback development instance')
    except Exception as error:
        raise SystemExit('Local startup refused ('+type(error).__name__+'). Check local server/configuration; no shared fallback.')
    if not args.check:
        app.run(host='127.0.0.1',port=int(cfg.get('FLASK_PORT','5002')),debug=False)


if __name__=='__main__':main()
