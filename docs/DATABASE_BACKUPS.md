# Daily database backup — review before enabling

This is a proposed operator runbook. No shared scheduled task or backup has been
created/enabled. Teammates must review the command, backup account privileges,
private destination, retention, monitoring and a restore rehearsal first.

## Private configuration and one-off dry rehearsal

Use the server's matching `mariadb-dump`/`mysqldump` version. Create an owner-only
folder OUTSIDE all Git repositories (and outside any public/cloud-sync folder).
Use NTFS inheritance removal and grant only the scheduling identity; include a
separate approved backup operator only if required. Store this private INI there:

```ini
[client]
host=<APPROVED_SERVER_HOST>
port=<APPROVED_SERVER_PORT>
user=<DEDICATED_BACKUP_USER>
password=<PRIVATE_BACKUP_PASSWORD>
```

Do not reuse another teammate's tailnet env. The dedicated backup account needs
SELECT, SHOW VIEW, TRIGGER and the version-specific routine/event metadata read
privileges required by the flags. Server operator must check MariaDB 10.4 routine
metadata privileges (`mysql.proc`) or MySQL's corresponding requirements. Do not
grant global administrator privileges just to make a failing dump pass. No
credential is passed on the command line; only the private INI path is passed.

The reviewed script uses --single-transaction --quick --skip-lock-tables for
InnoDB, plus routines/triggers/events and hex blobs. Freeze concurrent DDL during
the backup window; a transactional dump does not protect concurrent schema edits
or nontransactional tables. It never runs seed/migrations or application writes.

Example (replace bracketed paths/values before execution):

```powershell
& '<PYTHON_EXE>' '<REVIEWED_TOOLS>\backup_database.py' --dump-exe '<DUMP_EXE>' --client-config '<PRIVATE_DIR>\backup.ini' --database turquoise_shared_db --output-dir '<PRIVATE_BACKUP_DIR>'
```

For a rehearsal use restaurant_management_db on the separate local instance,
not shared data. Successful output is atomically finalized as `.sql.gz`, accompanied
by `.sql.gz.json` containing its SHA-256 and creation timestamp. A failed dump is
left `.partial` and is never reported as successful. No automatic retention
removal occurs; adopt a reviewed encrypted/off-machine retention policy separately.
Compression is not encryption. Protect originals, backups and temporary files;
use approved encrypted storage for transport/off-machine copies.

## Proposed Windows daily task (NOT executed)

After review and a successful local restore rehearsal, the designated server
operator can create this task in **their** own environment. Use the server's
local scheduler identity, not a teammate laptop, and check Tailscale/network
availability if the approved destination is remote. Set the actual server-local
time explicitly; proposed schedule is 02:00 Europe/Istanbul.

```powershell
$action = New-ScheduledTaskAction -Execute '<PYTHON_EXE>' -Argument '"<REVIEWED_TOOLS>\backup_database.py" --dump-exe "<DUMP_EXE>" --client-config "<PRIVATE_DIR>\backup.ini" --database turquoise_shared_db --output-dir "<PRIVATE_BACKUP_DIR>"'
$trigger = New-ScheduledTaskTrigger -Daily -At '02:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2)
# Run only after team approval; choose the reviewed account in Task Scheduler.
Register-ScheduledTask -TaskName 'TURQUOISE-Daily-Backup' -Action $action -Trigger $trigger -Settings $settings -Description 'Reviewed private MariaDB backup; no credentials in arguments'
```

Use Task Scheduler's normal account-credential UI if unattended execution needs
it; do not paste passwords into scripts or chat. No firewall/policy bypass is
required or authorized. A schedule definition alone is not a monitoring system.

## Failure detection

The script returns exit code 1 on failure and records sanitized backup-status.json
when the output folder is writable. If that folder cannot be accessed, no status
can be written: Task Scheduler's LastTaskResult / Operational history must alert
on any nonzero exit or missed run. Enable task history and configure the team's
existing monitoring to notify the backup owner on failure or status older than
26 hours, including the case where the scheduled task never started. Do not mark
this task operational until that notification has been rehearsed. Never forward
raw client diagnostics/credentials to a shared channel.

Example inspection: `Get-ScheduledTaskInfo -TaskName TURQUOISE-Daily-Backup`.
Check both LastRunTime and LastTaskResult, plus latest backup timestamp. A success
from yesterday does not cover a failed/missed run today.

## Restore validation — separate empty local instance only

Never restore into the shared server or anyone's existing local schema. Create a
new MariaDB 10.4 instance with its OWN EMPTY data directory and loopback-only
port, e.g. 13418. Existing development server 13417 and recovered ports are not
restore targets. Obtain a private owner-only [client] INI for that instance.

1. Verify SHA-256 against `.sql.gz.json`, decompress and check stream integrity.
2. Before SQL, verify host is exactly 127.0.0.1, actual @@port is the chosen restore
   port, @@datadir is the new rehearsal directory, and the dumped database name
   is absent. Stop on any mismatch. Use only a trusted reviewed backup; SQL dumps
   contain executable SQL and may contain DEFINER statements needing review.
3. Restore using the matching mysql/mariadb client and the private local INI. Do
   not pipe through PowerShell text encoders, which can corrupt Unicode. A Python
   subprocess can stream gzip bytes directly to client's stdin, using
   `--defaults-file=<LOCAL_PRIVATE_INI>` as its first option. Never continue after
   a client error or reuse a partially restored schema automatically.
4. With a SELECT-only verification connection, compare table/view/trigger/FK
   counts and source snapshot audit counts. For this application expect 11 base
   tables; compare menu item totals, SUM(Payments.amount), eligible CLOSED-order
   counts/totals, MIN/MAX payment times and v_order_total_audit differences with
   the known snapshot. For concurrent live writes, take baseline audit values
   from the same snapshot rather than a later independent SELECT.
5. Run local admin/staff HTTP acceptance checks with synthetic local accounts,
   report generation and combined payment filters. Do not export account hashes
   or customer records in the validation report. Record engine version, backup
   timestamp/hash, checks, discrepancies and the restoration time.

A gzip checksum pass alone is NOT a successful restoration. This change includes
an offline-tested backup script; shared backup execution and full restore
certification remain operator/team work and are not claimed as completed.
