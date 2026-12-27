#!/usr/bin/env bash
# Builds and starts the project of every lesson in steps/, sends real requests and writes down what came back.
# Needs JDK 25, curl, jq, a free port 8080 and the database of compose.yaml: docker compose up -d --wait
# WARNING: it empties that database.
# Usage: docs/record-steps-session.sh WORK_FOLDER > docs/steps-session.md      (WORK_FOLDER must not exist yet)
set -euo pipefail

PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${1:?Usage: docs/record-steps-session.sh WORK_FOLDER}"
DB_CONTAINER="${DB_CONTAINER:-expense-tracker-db-1}"
URL=http://localhost:8080
APP=""
TOKEN=""
mkdir "$WORK"
trap 'stop' EXIT

sql() { docker exec -i "$DB_CONTAINER" psql -U expenses -d expenses -v ON_ERROR_STOP=1 -q "$@"; }
empty_database() { sql -c 'drop schema public cascade' -c 'create schema public' 2> /dev/null; }

stop() {
  if [ -n "$APP" ]; then
    kill "$APP" 2> /dev/null || true
    wait "$APP" 2> /dev/null || true
    APP=""
  fi
}

# start LESSON [VARIANT] : assemble, build the jar, run it
start() {
  stop
  local name="$1${2:+-$2}"
  "$PROJECT/steps/assemble.sh" "$1" "$WORK/$name" "${2-}"
  (cd "$WORK/$name" && ./mvnw -B -q package -DskipTests > build.log 2>&1)
  LOG="$WORK/$name/app.log"
  SEEN=0
  java -jar "$WORK/$name"/target/expenses-*.jar --logging.level.org.hibernate.SQL="${SQL_LOG:-info}" > "$LOG" 2>&1 &
  APP=$!
  for _ in $(seq 1 60); do
    if grep -q 'Started ExpensesApplication' "$LOG"; then return 0; fi
    if ! kill -0 "$APP" 2> /dev/null; then APP=""; return 1; fi
    sleep 0.5
  done
  return 1
}

title() { printf '\n## %s\n' "$1"; }
say() { printf '\n%s\n' "$1"; }

# call METHOD PATH [JSON]
call() {
  local args=(-sS -X "$1" -w '\n%{http_code}')
  printf '\n```text\n$ %s %s\n' "$1" "$2"
  [ -z "$TOKEN" ] || args+=(-H "Authorization: Bearer $TOKEN")
  if [ -n "${3-}" ]; then
    args+=(-H 'Content-Type: application/json' -d "$3")
    printf '%s\n' "$3"
  fi
  local answer status body
  answer="$(curl "${args[@]}" "$URL$2")"
  status="${answer##*$'\n'}"
  body="${answer%$'\n'*}"
  printf '\n%s\n' "$status"
  [ -z "$body" ] || jq -c 'if type == "object" and has("token") then .token = "<token>" else . end' <<< "$body" 2> /dev/null || printf '%s\n' "$body"
  printf '```\n'
}

# mark : from here on, log only looks at new lines
mark() { SEEN="$(wc -l < "$LOG")"; }
# log PATTERN [WIDTH] [LINES] : the matching lines of the app's log
log() { printf '\n```text\n'; tail -n +"$((SEEN + 1))" "$LOG" | grep -E "$1" | sed -E 's/^[0-9T:.+-]+ +//' | cut -c1-"${2:-220}" | head -"${3:-5}"; printf '```\n'; }

echo '# Every lesson step, run for real'
say 'Recorded by `docs/record-steps-session.sh`. Each answer is the status code and the body on one line.'

title maven
"$PROJECT/steps/assemble.sh" maven "$WORK/maven"
printf '\n```text\n$ ./mvnw -q compile exec:java -Dexec.mainClass=com.example.expenses.ExpenseReader\n'
(cd "$WORK/maven" && ./mvnw -B -q compile exec:java -Dexec.mainClass=com.example.expenses.ExpenseReader)
printf '```\n\n```text\n$ ./mvnw dependency:tree\n'
(cd "$WORK/maven" && ./mvnw -B dependency:tree | grep -E '(jar|\\-|\+-)' | grep -v -- '---' | sed 's/^\[INFO\] //')
printf '```\n'

title spring-boot-dau-tien
start spring-boot-dau-tien
call GET /hello
call GET /nothing
log 'Tomcat started|Started Expenses'

title nhan-du-lieu-tu-request
start nhan-du-lieu-tu-request
call GET /api/expenses
call POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}'
call POST /api/expenses '{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}'
call GET /api/expenses/1
call GET '/api/expenses?minAmount=20000'
call GET '/api/expenses?minAmount=abc'
call DELETE /api/expenses/2
say 'An expense that does not exist: 200 and an empty body. The lesson `tra-loi-dung-chuan` fixes this.'
call GET /api/expenses/99
say 'A field is missing. `long` cannot be null, so Jackson refuses it.'
call POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo"}'
log 'HttpMessageNotReadable' 260

title dependency-injection
start dependency-injection
call POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}'
call GET /api/expenses

title ba-lop
start ba-lop
call POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}'
call GET /api/expenses
say 'The rule of the service works, but the client sees a 500. The lesson `tra-loi-dung-chuan` fixes this.'
call POST /api/expenses '{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}'

title noi-postgresql
empty_database
start noi-postgresql
say 'The table does not exist yet:'
call GET /api/expenses
log 'PSQLException'
sql < "$PROJECT/steps/noi-postgresql/table.sql"
say 'After `docker compose exec -T db psql -U expenses -d expenses < table.sql`:'
call POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}'
call GET /api/expenses
start_again() { stop; java -jar "$WORK/$1"/target/expenses-*.jar > "$LOG" 2>&1 & APP=$!; until grep -q 'Started Expenses' "$LOG"; do sleep 0.5; done; }
start_again noi-postgresql
say 'After stopping and starting the app, the row is still there:'
call GET /api/expenses

title flyway
say 'The table from the previous lesson was made by hand, so Flyway refuses to start:'
if start flyway; then echo 'UNEXPECTED: it started'; fi
log '^Caused by: org.flywaydb.*non-empty schema' 400 1
empty_database
"$WORK/flyway/mvnw" -v > /dev/null
java -jar "$WORK/flyway"/target/expenses-*.jar > "$LOG" 2>&1 & APP=$!
until grep -q 'Started Expenses' "$LOG"; do sleep 0.5; done
say 'After emptying the database (`docker compose down -v`, then `docker compose up -d --wait`):'
log 'Migrating schema|Successfully applied'
call POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}'
printf '\n```text\n$ select version, description, success from flyway_schema_history\n'
sql -c 'select version, description, success from flyway_schema_history'
printf '```\n'

title jpa-entity-va-repository
SQL_LOG=debug start jpa-entity-va-repository
call GET '/api/expenses?minAmount=20000'
log 'org.hibernate.SQL' 300
call POST /api/expenses '{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}'
say 'The entity is also the request body, so a client can send an id and change a row that already exists:'
call POST /api/expenses '{"id": 1, "spentOn": "2026-12-20", "note": "Changed by a POST", "amount": 1}'
call GET /api/expenses

title dto-va-validation
start dto-va-validation
call POST /api/expenses '{"id": 1, "spentOn": "2026-12-22", "note": "Bun cha", "amount": 50000}'
say 'Invalid input is refused, but the answer does not say which field is wrong. The next lesson fixes this.'
call POST /api/expenses '{"spentOn": "2026-12-20", "note": " ", "amount": -5}'

title tra-loi-dung-chuan
start tra-loi-dung-chuan
call POST /api/expenses '{"spentOn": "2026-12-20", "note": " ", "amount": -5}'
call POST /api/expenses '{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}'
call GET /api/expenses/99
call PUT /api/expenses/1 '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}'
call DELETE /api/expenses/3

title quan-he-va-n-plus-1
SQL_LOG=debug start quan-he-va-n-plus-1
for name in Food Coffee Transport; do call POST /api/categories "{\"name\": \"$name\"}"; done
call PUT /api/expenses/1 '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}'
call PUT /api/expenses/2 '{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000, "categoryId": 3}'
call POST /api/expenses '{"spentOn": "2026-12-22", "note": "Ca phe sua da", "amount": 29000, "categoryId": 2}'
mark
call GET /api/expenses
say 'One query for three expenses and their categories:'
log 'org.hibernate.SQL' 330
say '**Variant 1-lazy-without-graph**: the category is loaded late, after the session has closed.'
SQL_LOG=debug start quan-he-va-n-plus-1 1-lazy-without-graph
call GET /api/expenses
log 'LazyInitializationException' 260 1
say '**Variant 2-eager**: no error, but one query for the list and one more for every category.'
SQL_LOG=debug start quan-he-va-n-plus-1 2-eager
mark
call GET /api/expenses
log 'org.hibernate.SQL' 220 10

title transactional
say '**Variant 1-crash-without-transactional**: merge Coffee (2) into Food (1), and crash between the two steps.'
start transactional 1-crash-without-transactional
call POST /api/categories/2/merge-into/1
say 'Half of the work stayed: the coffee is in Food, and the category Coffee is still there.'
call GET /api/expenses/4
call GET /api/categories
call PUT /api/expenses/4 '{"spentOn": "2026-12-22", "note": "Ca phe sua da", "amount": 29000, "categoryId": 2}'
say '**Variant 2-crash-with-transactional**: the same crash, with `@Transactional` on `merge`.'
start transactional 2-crash-with-transactional
call POST /api/categories/2/merge-into/1
say 'Nothing changed: the coffee is still in Coffee.'
call GET /api/expenses/4
say '**Variant 3-modifying-without-transactional**: a `@Modifying` query refuses to run without a transaction.'
start transactional 3-modifying-without-transactional
call POST /api/categories/2/merge-into/1
log 'TransactionRequired' 260 1
say '**The right version**:'
start transactional
call PUT /api/expenses/4 '{"spentOn": "2026-12-22", "note": "Ca phe sua da, no ice", "amount": 29000, "categoryId": 2}'
call POST /api/categories/2/merge-into/1
call GET /api/expenses/4
call GET /api/categories

title phan-trang
SQL_LOG=debug start phan-trang
mark
call GET '/api/expenses?page=0&size=2'
log 'org.hibernate.SQL' 420
call GET '/api/expenses?page=1&size=2'
call GET '/api/expenses?month=2026-12&categoryId=1'
call GET '/api/expenses?size=1000'

title dang-ky-va-mat-khau
start dang-ky-va-mat-khau
call POST /api/auth/register '{"email": "lan@example.com", "password": "correct horse battery"}'
printf '\n```text\n$ select email, left(password_hash, 20) from app_user\n'
sql -Atc 'select email, left(password_hash, 20) from app_user'
printf '```\n'
call POST /api/auth/register '{"email": "Lan@example.com", "password": "correct horse battery"}'
call GET /api/expenses/1

title dang-nhap-bang-jwt
start dang-nhap-bang-jwt
call GET /api/expenses/1
call POST /api/auth/login '{"email": "lan@example.com", "password": "correct horse battery"}'
token_of() { curl -sS "$URL/api/auth/login" -H 'Content-Type: application/json' -d "{\"email\": \"$1\", \"password\": \"correct horse battery\"}" | jq -r .token; }
TOKEN="$(token_of lan@example.com)"
printf '\nThe middle part of the token, decoded:\n\n```json\n'
jq -Rc 'split(".")[1] | gsub("-"; "+") | gsub("_"; "/") | @base64d | fromjson' <<< "$TOKEN"
printf '```\n'
say 'With the token of Lan:'
call GET /api/expenses/1
TOKEN=""
call POST /api/auth/register '{"email": "minh@example.com", "password": "correct horse battery"}'
TOKEN="$(token_of minh@example.com)"
say 'With the token of Minh. Signed in, but this is the expense of Lan. The next lesson fixes this.'
call GET /api/expenses/1

title du-lieu-cua-ai-nguoi-nay-xem
start du-lieu-cua-ai-nguoi-nay-xem
say 'The migration gave the old rows to the first user, Lan. Minh asks for one of them:'
call GET /api/expenses/1
call GET /api/expenses
TOKEN="$(token_of lan@example.com)"
say 'Lan asks for the same one:'
call GET /api/expenses/1
