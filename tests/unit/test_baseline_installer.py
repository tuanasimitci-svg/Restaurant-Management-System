import tempfile
import unittest
from pathlib import Path
from tools.install_baseline import settings,check_version,InstallRefused,install

class Cursor:
    def __init__(self,c):self.c=c;self.row=None
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def execute(self,sql,params=()):
        self.c.sql.append(sql)
        if 'GET_LOCK' in sql:self.row={'acquired':1}
        elif 'VERSION()' in sql:self.row={'version':'10.4.32-MariaDB'}
        elif 'SCHEMATA' in sql:self.row={'n':self.c.exists}
        else:self.row={}
    def fetchone(self):return self.row
class Connection:
    def __init__(self,exists):self.exists=exists;self.sql=[]
    def cursor(self):return Cursor(self)
    def rollback(self):pass

class BaselineInstallerTests(unittest.TestCase):
    def test_recovered_port_refused_before_connect(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'private.ini';p.write_text('[client]\nhost=127.0.0.1\nport=3308\nuser=synthetic\n')
            with self.assertRaises(InstallRefused):settings(p)
    def test_remote_host_refused(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'private.ini';p.write_text('[client]\nhost=example.invalid\nport=3306\nuser=synthetic\n')
            with self.assertRaises(InstallRefused):settings(p)
    def test_version_gate(self):
        check_version('10.4.32-MariaDB','mariadb');check_version('8.4.3','mysql8')
        for v in ('10.5.29-MariaDB','10.6.28-MariaDB','10.11.20-MariaDB','10.11.20-MariaDB-log'):check_version(v,'mariadb')
        for v,e in [('8.0.15','mysql8'),('10.4.32-MariaDB','mysql8'),('8.4.3','mariadb'),('9.0.0','mysql8'),
                    ('10.3.39-MariaDB','mariadb'),('11.4.5-MariaDB','mariadb'),('10.11.20','mariadb'),('10.11.20-MariaDB','mysql8')]:
            with self.assertRaises(InstallRefused):check_version(v,e)
    def test_existing_database_refused_without_mutations(self):
        c=Connection(1)
        with self.assertRaises(InstallRefused):install(c,'mariadb',True,'restaurant_management_db')
        self.assertFalse(any(s.startswith(('CREATE','INSERT','UPDATE','ALTER','DROP')) for s in c.sql))
    def test_check_only_does_not_install(self):
        c=Connection(0);self.assertEqual(install(c,'mariadb')['writes'],0)
        self.assertFalse(any(s.startswith(('CREATE','INSERT','UPDATE','ALTER','DROP')) for s in c.sql))
    def test_exact_confirmation_required(self):
        c=Connection(0)
        with self.assertRaises(InstallRefused):install(c,'mariadb',True,'wrong')
        self.assertFalse(any(s.startswith(('CREATE','INSERT','UPDATE','ALTER','DROP')) for s in c.sql))
