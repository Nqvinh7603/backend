---
title: Backup and restore
goal: Have a copy of the database somewhere else every night, and have restored from one with your own hands.
minutes: 40
---

Your code is on GitHub and your image is on GHCR. The expenses of your users exist only once, in a volume on the server. One `DELETE` without a `WHERE`, one broken disk or one `down -v`, and they are gone.

## In plain words

A **backup** is a copy of the data at one moment, kept apart from the original. To **restore** is to rebuild the data from that copy.

A volume is not a backup. It keeps data when a container is replaced, but if you delete a row by mistake, the volume loses that row too.

Two questions to answer first:

- How much data can you afford to lose? A backup every night means you may lose almost a day.
- How soon must it be running again?

## Try it

**Step 1: the backup script.** In the project, create `scripts/backup.sh`:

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

- `set -euo pipefail`: stop as soon as one command fails, instead of going on as if nothing had happened.
- `cd "$(dirname "$0")/.."`: work in the folder that contains `scripts`, wherever the script was called from.
- `pg_dump`: a program that comes with PostgreSQL. It reads the whole database and writes one file. `-T` means that no screen is needed.
- `find … -delete`: delete copies older than about 14 days.

**Step 2: the restore script**, `scripts/restore.sh`:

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

`$1` is the first word you type after the name of the script, `$2` the second. If you name no database, it restores into a **new** one called `expenses_restore`. The live data is not touched.

**Step 3: put them on the server.** Tell Git that these two files may be executed:

```bash
git add scripts
git update-index --chmod=+x scripts/backup.sh scripts/restore.sh
```

In the `deploy` job of `ci.yml`, add `scripts` to the line that copies files, then commit and merge:

```yaml file=".github/workflows/ci.yml"
        run: scp -r compose.prod.yaml Caddyfile scripts "$SSH_TARGET:expenses/"
```

**Step 4: run it once by hand** on the server, in `~/expenses`:

```bash
scripts/backup.sh
```

```text
Saved backups/expenses-2026-12-27-215707.dump (9769 bytes)
```

**Step 5: put it on a schedule.** **cron** comes with Linux and runs commands at set times. Type `crontab -e` and add this at the end:

```text
0 3 * * * cd /home/deploy/expenses && scripts/backup.sh >> backups/backup.log 2>&1
```

The five fields at the start are minute, hour, day, month and weekday. A `*` means "every". So this is 3 in the morning every day, by the clock of the server, which is usually UTC. The part after `>>` writes the results to `backup.log`.

**Step 6: take a copy off the server.** If the server is lost, the backups on it are lost as well. From your own machine, fetch the whole folder:

```bash
scp -r deploy@203.0.113.10:expenses/backups .
```

## Inside the machine

```mermaid
flowchart LR
    A["Database expenses"] -->|"pg_dump"| B[".dump file on the server"]
    B -->|"scp"| C["Copy somewhere else"]
    B -->|"pg_restore"| D["Database expenses_restore"]
    D --> E["Count rows, compare"]
```

On a large database `pg_dump` runs for minutes while users keep writing. Why is the copy not half old and half new? It reads every table in **one transaction** and sees the data as it was when it began. An expense written later will be in tomorrow night's copy.

Why not simply copy the folder of the volume? PostgreSQL is writing to many files in there. Copied while it runs, each file comes from a different moment, and together they may not open at all.

## Common mistakes

**Never having restored.** A file being there does not mean that it works. Until you have restored from it, a backup is only a hope.

**A backup that fails in silence.** If the database is down at 3 in the morning, `pg_dump` fails, but the `>` has already created an empty file. The script writes to a `.part` name first, so that empty file never gets the ending `.dump`. You still have to look at the date of the newest copy.

**Leaving copies lying around.** They contain emails and every expense. Do not keep them in the repository or in a shared folder. `.gitignore` must have the line `backups/`.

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
You restore when you are in a panic, and that is when you mistype a name. A refusal costs a minute. Overwriting costs the data you still had.
::::

::::deep[The server burns down and you have a copy on your laptop. What are the steps?]
Rent a new server, copy the Compose files and `.env` (keep a copy of it in a safe place), start only `db`, restore into the database `expenses`, then start everything. Last, point DNS to the new IP address.
::::

## When an interviewer asks

:::interview[How do you back up the database of your project, and how do you know that it works?]{level=junior}
**Every night cron runs `pg_dump` into one compressed file. I keep 14 days, with a copy away from the server. I know it works because I restored it into another database and compared the number of rows.**

`pg_dump` reads in one transaction, so the data is consistent while the app keeps running. With one backup a night we may lose almost a day, which is acceptable for this project.
:::
