"""Private, atomic MariaDB/MySQL logical backup. Does not schedule itself."""
import argparse
import configparser
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]


def outside_repository(path):
    path=Path(path).resolve()
    if path==ROOT or ROOT in path.parents or any((parent/'.git').exists() for parent in [path,*path.parents]):
        raise ValueError('Private files and backups must be outside Git repositories')
    return path


def backup(dump_exe, client_config, database, output_dir):
    config=outside_repository(client_config)
    output=outside_repository(output_dir)
    parsed=configparser.ConfigParser(interpolation=None)
    if not parsed.read(config,encoding='utf-8-sig') or not parsed.has_section('client'):
        raise ValueError('Private [client] configuration required')
    if database not in ('restaurant_management_db','turquoise_shared_db'):
        raise ValueError('Unexpected project database')
    output.mkdir(parents=True,exist_ok=True)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    name=output/f'{database}-{stamp}.sql.gz'
    partial=name.with_suffix(name.suffix+'.partial')
    command=[str(dump_exe),f'--defaults-file={config}','--single-transaction','--quick','--skip-lock-tables',
             '--hex-blob','--routines','--triggers','--events','--default-character-set=utf8mb4','--databases',database]
    try:
        # Raw client errors are private and never forwarded to console/status logs.
        with tempfile.TemporaryFile() as errors, partial.open('xb') as target:
            with subprocess.Popen(command,stdout=subprocess.PIPE,stderr=errors) as process:
                with gzip.GzipFile(fileobj=target,mode='wb') as compressed:
                    while chunk:=process.stdout.read(1024*1024):compressed.write(chunk)
                code=process.wait()
                if code:raise RuntimeError('Dump process failed; check backup privileges/server and Task Scheduler history')
        partial.replace(name)
        with name.open('rb') as stream:
            digest=hashlib.file_digest(stream,'sha256').hexdigest()
        manifest={'database':database,'created_utc':stamp,'sha256':digest,'bytes':name.stat().st_size,
                  'engine':'mysql/mariadb','consistent_snapshot':'InnoDB; freeze schema changes during backup'}
        name.with_suffix(name.suffix+'.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
        (output/'backup-status.json').write_text(json.dumps({'success':True,'created_utc':stamp,'file':name.name}),encoding='utf-8')
        return name
    except Exception:
        (output/'backup-status.json').write_text(json.dumps({'success':False,'attempt_utc':stamp,'message':'Backup failed. Check scheduled task exit code and private server configuration.'}),encoding='utf-8')
        # Leave only a clearly marked incomplete file for private inspection.
        raise


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--dump-exe',type=Path,required=True)
    p.add_argument('--client-config',type=Path,required=True)
    p.add_argument('--database',choices=('restaurant_management_db','turquoise_shared_db'),required=True)
    p.add_argument('--output-dir',type=Path,required=True)
    args=p.parse_args()
    try:
        path=backup(args.dump_exe,args.client_config,args.database,args.output_dir)
        print('Backup completed:',path.name)
    except Exception as error:
        print('Backup failed ('+type(error).__name__+'). No successful backup recorded.',file=sys.stderr)
        raise SystemExit(1)


if __name__=='__main__':main()
