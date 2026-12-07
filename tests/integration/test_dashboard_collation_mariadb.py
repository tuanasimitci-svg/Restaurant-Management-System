"""Explicit owned MariaDB collation regression fixture; never loads any .env.

Run only with --allow-fixtures and a newly initialized, marked data directory.
Starts/stops its own loopback MariaDB process; refuses an occupied port/schema.
"""
import argparse
from datetime import datetime
from decimal import Decimal
from pathlib import Path
import socket,subprocess,sys,time
import pymysql
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from backend.app.admin_dashboard import dashboard_sql
from backend.app.routes import RECOGNIZED_ORDER


def run_owned_fixture(data,old_query=None):
    data=data.resolve()
    if not (data/'.dashboard-collation-owned-test').is_file():raise RuntimeError('Missing owned fixture marker')
    try:
        with socket.create_connection(('127.0.0.1',13419),.3):pass
    except OSError:pass
    else:raise RuntimeError('Test port already in use; refused')
    binary=Path(r'C:\xampp\mysql\bin\mysqld.exe')
    with (data/'fixture-server.log').open('ab') as log:
        process=subprocess.Popen([str(binary),'--no-defaults',f'--basedir={binary.parent.parent}',f'--datadir={data}','--port=13419','--bind-address=127.0.0.1','--skip-name-resolve','--character-set-server=utf8mb4','--collation-server=utf8mb4_unicode_ci'],stdout=log,stderr=log,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    connection=None
    try:
        for _ in range(60):
            try:
                connection=pymysql.connect(host='127.0.0.1',port=13419,user='root',password='',charset='utf8mb4',cursorclass=pymysql.cursors.DictCursor,connect_timeout=1)
                break
            except pymysql.MySQLError:
                if process.poll() is not None:raise RuntimeError('Owned test server failed to start')
                time.sleep(.15)
        if connection is None:raise RuntimeError('Owned test connection unavailable')
        with connection.cursor() as q:
            q.execute('SELECT @@port AS port,@@datadir AS datadir,VERSION() AS version')
            identity=q.fetchone()
            assert identity['port']==13419 and Path(identity['datadir']).resolve()==data and identity['version'].startswith('10.4.')
            print('LOCAL_TEST_TARGET_VERIFIED: loopback 13419, owned data directory, MariaDB 10.4')
            q.execute("SELECT COUNT(*) AS n FROM information_schema.SCHEMATA WHERE SCHEMA_NAME='turquoise_dashboard_collation_test'")
            assert q.fetchone()['n']==0,'Existing test schema refused; no reset'
            q.execute('CREATE DATABASE turquoise_dashboard_collation_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
            connection.select_db('turquoise_dashboard_collation_test')
            statements=[
                'CREATE TABLE Restaurant_Tables(table_id INT PRIMARY KEY,table_number INT) ENGINE=InnoDB',
                'CREATE TABLE Orders(order_id INT PRIMARY KEY,table_id INT,status VARCHAR(20),total_amount DECIMAL(18,2),closed_at DATETIME) ENGINE=InnoDB',
                "CREATE TABLE Menu_Items(menu_item_id INT PRIMARY KEY,item_name VARCHAR(80) COLLATE utf8mb4_turkish_ci,item_name_tr VARCHAR(120) COLLATE utf8mb4_turkish_ci,category VARCHAR(60) COLLATE utf8mb4_unicode_ci) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
                'CREATE TABLE Order_Items(order_id INT,menu_item_id INT,quantity INT,unit_price DECIMAL(18,2)) ENGINE=InnoDB',
                'CREATE TABLE Payments(payment_id INT PRIMARY KEY,order_id INT,amount DECIMAL(18,2),paid_at DATETIME,method VARCHAR(20) COLLATE utf8mb4_general_ci) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
                'INSERT INTO Restaurant_Tables VALUES(1,42)',
                "INSERT INTO Orders VALUES(1,1,'CLOSED',150,'2026-10-22 23:59:59'),(2,NULL,'BILLED',50,NULL),(3,NULL,'CANCELLED',90,'2026-10-22 12:00:00')",
                "INSERT INTO Menu_Items VALUES(1,'Çorba','Mercimek Çorbası','Yemek'),(2,'Türk Kahvesi',NULL,'İçecek')",
                'INSERT INTO Order_Items VALUES(1,1,2,50),(1,2,2,25),(2,2,2,25),(3,1,1,90)',
                "INSERT INTO Payments VALUES(1,1,50,'2026-10-22 12:00:00','CASH'),(2,1,100,'2026-10-22 23:59:59','CARD'),(3,2,20,'2026-10-22 13:00:00','CARD')",
            ]
            for statement in statements:q.execute(statement)
        connection.commit()
        params=(datetime(2026,10,22),datetime(2026,10,23))*2
        with connection.cursor() as q:
            if old_query:
                try:q.execute(Path(old_query).read_text(encoding='utf-8').replace('{recognized_order}',RECOGNIZED_ORDER),params)
                except pymysql.MySQLError as error:
                    assert error.args[0]==1271
                    print('ORIGINAL_QUERY: reproduced error 1271 on isolated mixed-collation fixture')
                else:raise AssertionError('Original query did not reproduce expected collation regression')
            q.execute(dashboard_sql(RECOGNIZED_ORDER),params);rows=q.fetchall()
            summary=next(r for r in rows if r['kind']=='summary');collection=next(r for r in rows if r['kind']=='collection')
            assert summary['amount']==Decimal('150') and int(summary['quantity'])==1
            assert collection['amount']==Decimal('170')
            assert sum(r['amount'] for r in rows if r['kind']=='category')==summary['amount']
            assert sum(r['amount'] for r in rows if r['kind']=='daily')==summary['amount']
            assert {r['label'] for r in rows if r['kind']=='category'}=={'Yemek','İçecek'}
            assert any(r['label']=='Türk Kahvesi' for r in rows)
            print('FIXED_QUERY: PASS; Turkish text, totals, split/partial payment and midnight bounds verified')
            empty=(datetime(2020,1,1),datetime(2020,1,2))*2
            q.execute(dashboard_sql(RECOGNIZED_ORDER),empty);rows=q.fetchall()
            assert len(rows)==3 and all(r['amount']==0 for r in rows)
            print('EMPTY_PERIOD: PASS; zero summaries only, no fake category/payment rows')
    finally:
        if connection:
            try:
                connection.rollback()
                with connection.cursor() as q:q.execute('SHUTDOWN')
            except pymysql.MySQLError:pass
            connection.close()
        try:process.wait(timeout=8)
        except subprocess.TimeoutExpired:process.terminate();process.wait(timeout=5)
        print('OWNED_TEST_SERVER_STOPPED; no existing local/shared server changed')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--data-dir',type=Path,required=True)
    p.add_argument('--old-query',type=Path)
    p.add_argument('--allow-fixtures',action='store_true')
    args=p.parse_args()
    if not args.allow_fixtures:p.error('Explicit --allow-fixtures required')
    run_owned_fixture(args.data_dir,args.old_query)
