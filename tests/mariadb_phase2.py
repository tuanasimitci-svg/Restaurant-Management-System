"""Real MariaDB checks via XAMPP CLI. No install/reset/seed/commit operations.

Every mutation test creates its own fixtures and rolls them back. Error exits
disconnect, which also rolls back uncommitted InnoDB rows. No passwords stored.
Run preseed then postseed; raw SQL/results are saved inside the workspace.
"""
from pathlib import Path
import argparse
import hashlib
import json
import re
import subprocess
import uuid

ROOT = Path(__file__).resolve().parents[1]
DB = 'restaurant_management_db'
CLIENT = Path('C:/xampp3/mysql/bin/mysql.exe')
MODE = "SET SESSION sql_mode='STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';\n"
TABLES = ['Customers','Restaurant_Tables','Employees','Menu_Items','Reservations','Orders','Order_Items','Payments','Reservation_Orders']
LOG = ROOT / 'docs/sql_results'
LOG.mkdir(exist_ok=True)
results = []

def execute(label, sql, expected_error=None, assert_pass=False):
    uses = re.findall(r'\bUSE\s+(\w+)',sql,re.I)
    assert all(x == DB for x in uses), 'Refusing another database scope'
    assert not re.search(r'\b(DROP|TRUNCATE|COMMIT)\b|SET\s+GLOBAL',re.sub(r'--[^\n]*','',sql),re.I), 'Test runner never resets/commits'
    cp = subprocess.run([str(CLIENT),'--no-defaults','--protocol=TCP','--host=127.0.0.1',
        '--port=3306','--user=root',f'--database={DB}','--default-character-set=utf8mb4','--batch'],
        input=MODE+sql,text=True,encoding='utf-8',capture_output=True)
    error = re.search(r'ERROR (\d+)',cp.stderr)
    actual_error = int(error[1]) if error else None
    passed = (cp.returncode != 0 and actual_error == expected_error) if expected_error else cp.returncode == 0
    if assert_pass:
        passed = passed and '\tFAIL' not in cp.stdout and '\tPASS' in cp.stdout
    (LOG / f'{label}.sql').write_text(MODE+sql,encoding='utf-8')
    (LOG / f'{label}.txt').write_text(cp.stdout+cp.stderr,encoding='utf-8')
    results.append(dict(test=label,passed=passed,expected_error=expected_error,actual_error=actual_error,exit_code=cp.returncode))
    return cp.stdout

def fixture():
    tag = uuid.uuid4().hex[:20]
    return f"""START TRANSACTION;
INSERT INTO Customers(first_name,last_name,email) VALUES ('Test','Fixture','{tag}@example.test'); SET @c=LAST_INSERT_ID();
INSERT INTO Restaurant_Tables(table_number,capacity) VALUES (60000,4); SET @t=LAST_INSERT_ID();
INSERT INTO Employees(employee_code,first_name,last_name,role,hired_on) VALUES ('T-{tag}','Test','Fixture','WAITER','2025-01-01'); SET @e=LAST_INSERT_ID();
INSERT INTO Menu_Items(item_code,item_name,category,current_price) VALUES ('T-{tag}','Test Item','Test',12.50); SET @m=LAST_INSERT_ID();
INSERT INTO Reservations(customer_id,table_id,starts_at,ends_at,party_size) VALUES (@c,@t,'2040-01-01 18:00:00','2040-01-01 20:00:00',2); SET @r=LAST_INSERT_ID();
INSERT INTO Orders(customer_id,table_id,employee_id) VALUES (@c,@t,@e); SET @o=LAST_INSERT_ID();
INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity) VALUES (@o,1,@m,2);
INSERT INTO Reservation_Orders(reservation_id,order_id) VALUES (@r,@o);
"""

def fingerprint():
    sql = '\n'.join(f'SELECT * FROM {t} ORDER BY '+('order_id,line_number' if t=='Order_Items' else ('reservation_id' if t=='Reservation_Orders' else {'Customers':'customer_id','Restaurant_Tables':'table_id','Employees':'employee_id','Menu_Items':'menu_item_id','Reservations':'reservation_id','Orders':'order_id','Payments':'payment_id'}[t]))+';' for t in TABLES)
    out = execute('dataset_fingerprint',sql)
    return hashlib.sha256(out.encode()).hexdigest()

parser = argparse.ArgumentParser()
parser.add_argument('stage',choices=['preseed','postseed'])
args = parser.parse_args()

if args.stage == 'preseed':
    execute('metadata',"SELECT VERSION(),@@foreign_key_checks,@@check_constraint_checks,@@sql_mode; SELECT TABLE_TYPE,COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() GROUP BY TABLE_TYPE; SELECT CONSTRAINT_TYPE,COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() GROUP BY CONSTRAINT_TYPE; SELECT TRIGGER_NAME,ACTION_TIMING,EVENT_MANIPULATION FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME;")
    execute('smoke',(ROOT/'tests/sql/schema_smoke_mariadb.sql').read_text(encoding='utf-8'),assert_pass=True)
    checks = {
      'Customers': {'first_name':"''",'last_name':"''",'phone':"''",'email':"''"},
      'Restaurant_Tables': {'table_number':'0','capacity':'0','is_active':'2'},
      'Employees': {'employee_code':"''",'first_name':"''",'last_name':"''",'email':"''",'role':"'INVALID'",'is_active':'2'},
      'Menu_Items': {'item_code':"''",'item_name':"''",'category':"''",'current_price':'0','is_available':'2'},
      'Reservations': {'ends_at':"'2040-01-01 17:00:00'",'party_size':'0','status':"'INVALID'"},
      'Orders': {'order_type':"'INVALID'",'table_id':'NULL','status':"'INVALID'",'total_amount':'-1','closed_at':"'2040-01-01 18:00:00'"},
      'Order_Items': {'line_number':'0','quantity':'0','unit_price':'-1'},
      'Payments': {'amount':'0','method':"'INVALID'",'payment_reference':"''"},
    }
    targets = {'Customers':'customer_id=@c','Restaurant_Tables':'table_id=@t','Employees':'employee_id=@e','Menu_Items':'menu_item_id=@m','Reservations':'reservation_id=@r','Orders':'order_id=@o','Order_Items':'order_id=@o AND line_number=1','Payments':'payment_id=@p'}
    for table,columns in checks.items():
        for col,value in columns.items():
            extra = "INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference) VALUES (@o,@e,1,'CASH',UUID()); SET @p=LAST_INSERT_ID();\n" if table=='Payments' else ''
            code = 1644 if table=='Order_Items' and col in ('line_number','unit_price') else 4025
            execute(f'check_{table}_{col}',fixture()+extra+f'UPDATE {table} SET {col}={value} WHERE {targets[table]};\nROLLBACK;',expected_error=code)
    # Price/line CHECKs are normally shielded by immutable-field triggers.
    execute('check_Order_Items_insert_line',fixture()+"INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity) VALUES (@o,0,@m,1); ROLLBACK;",expected_error=4025)
    fk_cases = [
      ('reservation_customer','UPDATE Reservations SET customer_id=999999999 WHERE reservation_id=@r;'),
      ('reservation_table','UPDATE Reservations SET table_id=999999999 WHERE reservation_id=@r;'),
      ('order_customer','UPDATE Orders SET customer_id=999999999 WHERE order_id=@o;'),
      ('order_table','UPDATE Orders SET table_id=999999999 WHERE order_id=@o;'),
      ('order_employee','UPDATE Orders SET employee_id=999999999 WHERE order_id=@o;'),
      ('item_order','INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity) VALUES (999999999,1,@m,1);'),
      ('item_menu','INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity) VALUES (@o,2,999999999,1);'),
      ('payment_order',"INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference) VALUES (999999999,@e,1,'CASH',UUID());"),
      ('payment_employee',"INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference) VALUES (@o,999999999,1,'CASH',UUID());"),
      ('link_reservation','INSERT INTO Reservation_Orders VALUES (999999999,999999999);'),
      ('link_order','DELETE FROM Reservation_Orders WHERE reservation_id=@r; INSERT INTO Reservation_Orders VALUES (@r,999999999);'),
    ]
    for label,sql in fk_cases:
        execute('fk_'+label,fixture()+sql+' ROLLBACK;',expected_error=1644 if label.startswith('item_') else 1452)
    for table,col,value in [('Customers','first_name','NULL'),('Reservations','customer_id','NULL'),('Orders','employee_id','NULL'),('Payments','amount','NULL')]:
        extra="INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference) VALUES (@o,@e,1,'CASH',UUID()); SET @p=LAST_INSERT_ID();\n" if table=='Payments' else ''
        execute(f'not_null_{table}',fixture()+extra+f'UPDATE {table} SET {col}={value} WHERE {targets[table]}; ROLLBACK;',expected_error=1048)
    uniques = [
      ('customer_email',"INSERT INTO Customers(first_name,last_name,email) SELECT 'Other','Test',email FROM Customers WHERE customer_id=@c;"),
      ('table_number','INSERT INTO Restaurant_Tables(table_number,capacity) VALUES (60000,2);'),
      ('employee_code',"INSERT INTO Employees(employee_code,first_name,last_name,role,hired_on) SELECT employee_code,'Other','Test','CHEF','2025-01-01' FROM Employees WHERE employee_id=@e;"),
      ('employee_email',"UPDATE Employees SET email='fixture@example.test' WHERE employee_id=@e; INSERT INTO Employees(employee_code,first_name,last_name,role,email,hired_on) VALUES (CONCAT('E-',LEFT(UUID(),20)),'Other','Test','CHEF','fixture@example.test','2025-01-01');"),
      ('item_code',"INSERT INTO Menu_Items(item_code,item_name,category,current_price) SELECT item_code,'Other','Test',1 FROM Menu_Items WHERE menu_item_id=@m;"),
      ('receipt',"INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference) VALUES (@o,@e,1,'CASH','TEST-RECEIPT'),(@o,@e,1,'CASH','TEST-RECEIPT');"),
      ('one_order_per_booking','INSERT INTO Reservation_Orders VALUES (@r,@o);'),
      ('one_booking_per_order',"INSERT INTO Reservations(customer_id,table_id,starts_at,ends_at,party_size) VALUES (@c,@t,'2040-01-02 18:00:00','2040-01-02 20:00:00',2); INSERT INTO Reservation_Orders VALUES (LAST_INSERT_ID(),@o);"),
    ]
    for label,sql in uniques: execute('unique_'+label,fixture()+sql+' ROLLBACK;',expected_error=1062)
    execute('restrict_customer',fixture()+'DELETE FROM Customers WHERE customer_id=@c; ROLLBACK;',expected_error=1451)
    execute('unavailable_menu',fixture()+'UPDATE Menu_Items SET is_available=FALSE WHERE menu_item_id=@m; INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity) VALUES (@o,2,@m,1); ROLLBACK;',expected_error=1644)
    for event,sql in [('insert','INSERT INTO Order_Items(order_id,line_number,menu_item_id,quantity) VALUES (@o,2,@m,1);'),('update','UPDATE Order_Items SET quantity=3 WHERE order_id=@o AND line_number=1;'),('delete','DELETE FROM Order_Items WHERE order_id=@o AND line_number=1;')]:
        execute('frozen_'+event,fixture()+"UPDATE Orders SET status='BILLED' WHERE order_id=@o; "+sql+' ROLLBACK;',expected_error=1644)
    execute('two_null_emails',fixture()+"INSERT INTO Customers(first_name,last_name) VALUES ('Null','One'),('Null','Two'); SELECT 'null emails',IF(COUNT(*)>=2,'PASS','FAIL') FROM Customers WHERE email IS NULL; ROLLBACK;",assert_pass=True)
    execute('collation_comparisons',"SELECT 'case',IF('A' COLLATE utf8mb4_unicode_ci='a','PASS','FAIL') UNION ALL SELECT 'accent',IF('e' COLLATE utf8mb4_unicode_ci='é','PASS','FAIL') UNION ALL SELECT 'padding',IF('X' COLLATE utf8mb4_unicode_ci='X ','PASS','FAIL');",assert_pass=True)
    # Explicitly demonstrate known semantic gaps; success is evidence of a gap, not protection.
    execute('semantic_gaps',fixture()+"INSERT INTO Reservations(customer_id,table_id,starts_at,ends_at,party_size) VALUES (@c,@t,'2040-01-01 19:00:00','2040-01-01 21:00:00',10); INSERT INTO Payments(order_id,employee_id,amount,method,payment_reference) VALUES (@o,@e,100,'CASH',UUID()); SELECT 'overlap/capacity/OPEN overpayment accepted: semantic checks NOT enforced' AS observation; ROLLBACK;")
else:
    before = fingerprint()
    execute('seed_integrity',"""SELECT 'exact row counts',IF((SELECT COUNT(*) FROM Customers)=6 AND (SELECT COUNT(*) FROM Restaurant_Tables)=5 AND (SELECT COUNT(*) FROM Employees)=6 AND (SELECT COUNT(*) FROM Menu_Items)=10 AND (SELECT COUNT(*) FROM Reservations)=6 AND (SELECT COUNT(*) FROM Orders)=6 AND (SELECT COUNT(*) FROM Order_Items)=12 AND (SELECT COUNT(*) FROM Payments)=5 AND (SELECT COUNT(*) FROM Reservation_Orders)=2,'PASS','FAIL') AS result;
SELECT 'trigger totals',IF(COUNT(*)=6 AND SUM(difference<>0)=0,'PASS','FAIL') FROM v_order_total_audit;
SELECT 'closed bills fully paid',IF(COUNT(*)=0,'PASS','FAIL') FROM v_order_balances WHERE status='CLOSED' AND balance_due<>0;
SELECT 'no overpayments',IF(COUNT(*)=0,'PASS','FAIL') FROM v_order_balances WHERE balance_due<0;
SELECT 'booking capacity',IF(COUNT(*)=0,'PASS','FAIL') FROM Reservations r JOIN Restaurant_Tables t ON t.table_id=r.table_id WHERE r.party_size>t.capacity;
SELECT 'no active overlap',IF(COUNT(*)=0,'PASS','FAIL') FROM Reservations a JOIN Reservations b ON a.table_id=b.table_id AND a.reservation_id<b.reservation_id AND a.starts_at<b.ends_at AND a.ends_at>b.starts_at WHERE a.status IN ('CONFIRMED','SEATED') AND b.status IN ('CONFIRMED','SEATED');
SELECT 'fulfillment consistency',IF(COUNT(*)=0,'PASS','FAIL') FROM Reservation_Orders x JOIN Reservations r ON r.reservation_id=x.reservation_id JOIN Orders o ON o.order_id=x.order_id WHERE NOT (r.customer_id <=> o.customer_id) OR NOT (r.table_id <=> o.table_id) OR o.order_type<>'DINE_IN';
SELECT 'single live order per table',IF(COUNT(*)=0,'PASS','FAIL') FROM (SELECT table_id FROM Orders WHERE status IN ('OPEN','BILLED') AND table_id IS NOT NULL GROUP BY table_id HAVING COUNT(*)>1) violations;
SELECT 'expected daily revenue',IF((SELECT sales_amount FROM v_daily_sales WHERE sales_date='2026-10-09')=840 AND (SELECT sales_amount FROM v_daily_sales WHERE sales_date='2026-10-10')=725,'PASS','FAIL');
""",assert_pass=True)
    for name in ['select_queries','join_queries','aggregate_queries','subqueries','view_queries']:
        execute(name,(ROOT/f'database/queries/{name}.sql').read_text(encoding='utf-8'))
    for name in ['update_examples','delete_examples']:
        execute(name,(ROOT/f'database/queries/{name}.sql').read_text(encoding='utf-8'),assert_pass=True)
    after = fingerprint()
    results.append(dict(test='main_dataset_unchanged_by_demonstrations',passed=before==after,before_sha256=before,after_sha256=after))

summary = dict(stage=args.stage,engine='MariaDB 10.4.32',results=results,passed=sum(r['passed'] for r in results),failed=sum(not r['passed'] for r in results))
(LOG/f'{args.stage}_summary.json').write_text(json.dumps(summary,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in summary.items() if k!='results'}))
for r in results:
    if not r['passed']: print('FAIL',r['test'],r.get('actual_error'))
raise SystemExit(1 if summary['failed'] else 0)
