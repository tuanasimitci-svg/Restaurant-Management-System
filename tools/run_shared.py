"""Opt-in shared client for this feature checkout. No account/provision options."""
import argparse,os,socket,sys
from pathlib import Path
from dotenv import dotenv_values
ROOT=Path(__file__).resolve().parents[1]


def shared_settings(path):
    path=Path(path).resolve()
    if path==ROOT or ROOT in path.parents:raise ValueError('Private env must stay outside the checkout')
    cfg=dotenv_values(path)
    expected={'DB_HOST':'100.100.66.119','DB_PORT':'13316','DB_NAME':'turquoise_shared_db','DB_PROFILE':'tailscale-shared','DB_USER':'tq_dev4'}
    if any(cfg.get(k)!=v for k,v in expected.items()) or not cfg.get('DB_PASSWORD') or len(cfg.get('SECRET_KEY',''))<32:
        raise ValueError('Assigned Nisan configuration is incomplete or has an unexpected target')
    return cfg


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--env-file',required=True,type=Path)
    p.add_argument('--check',action='store_true')
    args=p.parse_args()
    try:
        if (ROOT/'.git/HEAD').read_text(encoding='utf-8').strip()!='ref: refs/heads/feature/admin-sales-payments':
            raise ValueError('Expected task branch is not checked out')
        cfg=shared_settings(args.env_file)
        os.environ.update({k:v for k,v in cfg.items() if v is not None})
        os.environ['ALLOW_ROOT_DB']='false'
        sys.path.insert(0,str(ROOT/'backend'))
        from app import create_app
        from app.db import connect
        app=create_app()
        with app.app_context():
            c=connect()
            try:
                with c.cursor() as q:
                    q.execute('START TRANSACTION READ ONLY')
                    q.execute('SELECT DATABASE() AS db,CURRENT_USER() AS identity')
                    row=q.fetchone()
                    if row['db']!='turquoise_shared_db' or row['identity'].split('@')[0]!='tq_dev4':raise ValueError('Unexpected SQL target')
            finally:c.rollback();c.close()
        print('Shared SQL target verified. Source:',ROOT,'Branch: feature/admin-sales-payments')
        if args.check:return
        # Never stop an existing server, switch an occupied port, or deploy remotely.
        with socket.socket() as probe:probe.bind(('127.0.0.1',5001))
    except Exception as error:
        raise SystemExit('Shared startup stopped ('+type(error).__name__+'). Check private configuration/network or occupied port; no data/account changes.')
    @app.after_request
    def source_header(response):
        response.headers['X-Turquoise-Source']='feature/admin-sales-payments'
        response.headers['X-Turquoise-Dashboard']='pie-overview-v2'
        return response
    app.run(host='127.0.0.1',port=5001,debug=False)


if __name__=='__main__':main()
