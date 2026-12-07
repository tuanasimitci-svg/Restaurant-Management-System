"""Explicit private-env launcher. Never installs, seeds or migrates a database."""
import argparse,os,sys,socket
from pathlib import Path
from dotenv import dotenv_values
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file',type=Path,required=True)
    parser.add_argument('--port',type=int,default=5002)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args();path=args.env_file.resolve()
    if path==ROOT or ROOT in path.parents:raise SystemExit('Keep your private env outside the exported source folder.')
    cfg=dotenv_values(path)
    if not cfg.get('DB_PASSWORD') or not cfg.get('DB_USER') or cfg['DB_USER']=='root' or len(cfg.get('SECRET_KEY',''))<32:raise SystemExit('Private non-root SQL credentials and SECRET_KEY are required.')
    os.environ.update({k:v for k,v in cfg.items() if v is not None});os.environ['ALLOW_ROOT_DB']='false'
    from app import create_app
    from app.db import connect
    app=create_app()
    with app.app_context():
        c=connect()
        try:
            with c.cursor() as q:
                q.execute('START TRANSACTION READ ONLY');q.execute('SELECT DATABASE() AS db')
                if q.fetchone()['db']!=app.config['DB_NAME']:raise RuntimeError('Unexpected database')
        finally:c.rollback();c.close()
    print('Database connection verified. No schema or data changes.',flush=True)
    if not args.check:
        if not 1024<=args.port<=65535:raise SystemExit('Choose a nonprivileged localhost port.')
        app.run(host='127.0.0.1',port=args.port,debug=False,use_reloader=False)
if __name__=='__main__':main()
