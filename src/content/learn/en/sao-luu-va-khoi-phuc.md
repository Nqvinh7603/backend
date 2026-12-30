---
title: Backup and restore
goal: Have a copy of the database somewhere else every night, and have restored from one with your own hands.
minutes: 40
---

On a Friday night you log in to the database on the server to remove one test expense, and you type `DELETE` without the `WHERE`. Every expense Lan recorded over three months is gone, and that data existed only once, in a volume on the server. To get it back, you need a copy kept in another place, called a backup.

## Back up PostgreSQL to a file with pg_dump

**`pg_dump` reads a whole database and writes one file, and users can keep writing while it runs.**

`pg_dump` comes with PostgreSQL. Put the command in `scripts/backup.sh`:

```bash file="scripts/backup.sh"
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f "${COMPOSE_FILE_NAME:-compose.prod.yaml}")
FILE="backups/expenses-$(date +%Y-%m-%d-%H%M%S).dump"

umask 077 # the backup holds everything, so only this user may read it
mkdir -p backups

# -Fc is the custom format: compressed, and pg_restore can check it and pick parts of it.
# Write to a temporary name first, so a file that ends in .dump is always complete.
"${COMPOSE[@]}" exec -T db pg_dump -U expenses -Fc expenses > "$FILE.part"
mv "$FILE.part" "$FILE"

find backups -name 'expenses-*.dump' -mtime +14 -delete
echo "Saved $FILE ($(wc -c < "$FILE" | tr -d ' ') bytes)"
```

- `set -euo pipefail`: stops as soon as one command fails.
- The `cd` line: moves to the folder that contains `scripts`, wherever you call the script from.
- The `find` line: deletes copies older than about 14 days.

`pg_dump` reads every table in one transaction and sees only the data as it was when it began, so the copy is consistent. Do not copy the volume's folder while the database is running: each file would come from a different moment, and PostgreSQL might not be able to open it.

## Restore the database with pg_restore

**Restoring means loading a backup file into a database. By default this script uses a new one.**

Create `scripts/restore.sh`:

```bash file="scripts/restore.sh"
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

FILE="${1:?Usage: scripts/restore.sh FILE [DATABASE]}"
DATABASE="${2:-expenses_restore}"
COMPOSE=(docker compose -f "${COMPOSE_FILE_NAME:-compose.prod.yaml}")

psql_in() { "${COMPOSE[@]}" exec -T db psql -U expenses -d "$1" -v ON_ERROR_STOP=1 -Atc "$2"; }

if [ "$(psql_in postgres "select count(*) from pg_database where datname = '$DATABASE'")" = 0 ]; then
  psql_in postgres "create database \"$DATABASE\"" > /dev/null
fi

# Never write over data that is already there.
if [ "$(psql_in "$DATABASE" "select count(*) from pg_tables where schemaname = 'public'")" != 0 ]; then
  echo "The database $DATABASE already has tables. Nothing was changed." >&2
  exit 1
fi

# --single-transaction: everything comes back, or nothing does.
"${COMPOSE[@]}" exec -T db pg_restore -U expenses -d "$DATABASE" --single-transaction --exit-on-error < "$FILE"

echo "Restored $FILE into $DATABASE"
for table in app_user category expense; do
  echo "$table: $(psql_in "$DATABASE" "select count(*) from $table") rows"
done
```

`$1` is the file you type after the name of the script, `$2` the database. Without `$2` it restores into `expenses_restore` and leaves the live data alone. If the database already has tables, it stops.

## Schedule a nightly backup with cron

**Cron runs the backup every night but does not tell you when it fails, so check the date of the newest copy yourself.**

Mark these two files as executable in Git:

```bash
git add scripts
git update-index --chmod=+x scripts/backup.sh scripts/restore.sh
```

In the `deploy` job of `ci.yml`, add `scripts` to the line that copies files, then commit and merge:

```yaml file=".github/workflows/ci.yml"
        run: scp -r compose.prod.yaml Caddyfile scripts "$SSH_TARGET:expenses/"
```

On the server, in `~/expenses`, run it once by hand:

```bash
scripts/backup.sh
```

```text
Saved backups/expenses-2026-12-27-215707.dump (9769 bytes)
```

When that works, schedule it with cron, the Linux program that runs commands at set times. Type `crontab -e` and add this at the end:

```text
0 3 * * * cd /home/deploy/expenses && scripts/backup.sh >> backups/backup.log 2>&1
```

The five fields at the start are minute, hour, day, month and weekday, and a `*` means "every". This runs at 3 in the morning by the server's clock, which is usually UTC.

- If the database is down, `pg_dump` fails, but the `>` has already created an empty file. The script writes to a `.part` name first, so that empty file never gets the ending `.dump`.
- One backup a night means you may lose almost a day of data.

## Copy the backup off the server with scp

**If the server is lost, the backups on it are lost as well, so keep another copy somewhere else.**

From your own machine, fetch the whole folder:

```bash
scp -r deploy@203.0.113.10:expenses/backups .
```

It contains the emails and every expense of your users, so keep it out of the repository and out of shared folders. `.gitignore` must have the line `backups/`.

```mermaid
flowchart LR
    A["Database expenses"] -->|"pg_dump"| B[".dump file on the server"]
    B -->|"scp"| C["Copy somewhere else"]
    B -->|"pg_restore"| D["Database expenses_restore"]
    D --> E["Count rows, compare"]
```

The `pg_restore` step is often skipped, yet until you have restored from a file you do not know whether it works.

## Your turn

Rehearse it once, on the server:

1. Restore the newest copy, with the name of your own file:

```bash
scripts/restore.sh backups/expenses-2026-12-27-215707.dump
```

```text
Restored backups/expenses-2026-12-27-215707.dump into expenses_restore
app_user: 1 rows
category: 1 rows
expense: 3 rows
```

2. Count in the live database and compare. The numbers must match, apart from what was written after the backup:

```bash
docker compose -f compose.prod.yaml exec db psql -U expenses -d expenses -c "select count(*) from expense"
```

3. Run the restore again. It must refuse: `already has tables. Nothing was changed.`
4. Delete the rehearsal database, and read the name carefully before you press Enter:

```bash
docker compose -f compose.prod.yaml exec db psql -U expenses -d postgres -c "drop database expenses_restore"
```

The next morning, `backups` must have one more file.

## Check yourself

::::deep[You have a volume. Why do you still need a backup?]
A volume holds only the present state. A wrong delete, a broken disk or `down -v` takes it along. A backup holds yesterday's state, in another place.
::::

::::deep[Why does the restore script refuse a database that already has tables?]
When you need to restore, you are usually in a hurry and can easily mistype the database name. After a refusal you only have to type the command again. Overwriting the wrong database loses the data you still had.
::::

::::deep[The server burns down and you have a copy on your laptop. What are the steps?]
Rent a new server, copy the Compose files and `.env` (keep a copy of it in a safe place), start only `db`, restore into the database `expenses`, then start everything. Last, point DNS to the new IP address.
::::

## When an interviewer asks

:::interview[How do you back up the database of your project, and how do you know that it works?]{level=junior}
**Every night cron runs `pg_dump` into one compressed file. I keep 14 days, with a copy away from the server. I know it works because I restored it into another database and compared the number of rows.**

`pg_dump` reads in one transaction, so the data is consistent while the app keeps running. With one backup a night we may lose almost a day, which is acceptable for this project.
:::
