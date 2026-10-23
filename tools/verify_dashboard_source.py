"""Normal Windows shell check for the local 5001 feature server. GET only.
No cookies, credentials, environment files or database writes are used.
"""
import sys,urllib.request,urllib.error,subprocess,json
from pathlib import Path


def main():
    # Native process metadata is limited to the listener and safe path/flags.
    # Never print command lines: launch arguments may contain private file paths.
    script=r"""$ErrorActionPreference='Stop'; try { $tqListener=Get-NetTCPConnection -LocalPort 5001 -State Listen | Select-Object -First 1; if($null -eq $tqListener){throw 'No listener'}; $tqProcess=Get-CimInstance Win32_Process -Filter "ProcessId=$($tqListener.OwningProcess)"; [pscustomobject]@{Executable=$tqProcess.ExecutablePath;SharedLauncher=($tqProcess.CommandLine -match 'run_shared\.py')} | ConvertTo-Json -Compress } catch { Write-Output 'PROCESS_METADATA_UNAVAILABLE' }"""
    try:
        result=subprocess.run(['powershell.exe','-NoProfile','-Command',script],capture_output=True,text=True,timeout=15)
        if result.stdout.strip().startswith('{'):
            metadata=json.loads(result.stdout)
            executable=Path(metadata['Executable']) if metadata.get('Executable') else None
            print('LISTENER_EXECUTABLE:',executable or 'UNKNOWN')
            print('SHARED_LAUNCHER:',bool(metadata.get('SharedLauncher')))
            if executable and executable.parent.name.lower()=='scripts' and executable.parent.parent.name.lower()=='.venv':
                root=executable.parent.parent.parent
                print('INFERRED_CHECKOUT:',root)
                head=root/'.git/HEAD'
                print('CHECKOUT_BRANCH:',head.read_text().strip().removeprefix('ref: refs/heads/') if head.is_file() else 'NO_GIT_BRANCH (ZIP client or unknown)')
        else:print('PROCESS_METADATA_UNAVAILABLE: exact running checkout not confirmed')
    except Exception:print('PROCESS_METADATA_UNAVAILABLE: exact running checkout not confirmed')
    good=True
    for path in ['/login','/static/js/admin-overview.js','/api/reports/dashboard']:
        try:
            response=urllib.request.urlopen('http://127.0.0.1:5001'+path,timeout=8)
        except urllib.error.HTTPError as error:response=error
        except OSError:
            print('UNAVAILABLE:',path,'Local Flask server is not reachable.');good=False;continue
        with response:
            source=response.headers.get('X-Turquoise-Source','UNKNOWN')
            version=response.headers.get('X-Turquoise-Dashboard','UNKNOWN')
            expected=401 if path.startswith('/api/') else 200
            passed=response.code==expected and source=='feature/admin-sales-payments' and version=='pie-overview-v2'
            print('PASS' if passed else 'NOT_VERIFIED',path,'HTTP',response.code,'source',source,'dashboard',version)
            good=good and passed
    print('Anonymous API must return 401. Enter your own password only in the browser login form.')
    return 0 if good else 1


if __name__=='__main__':sys.exit(main())
