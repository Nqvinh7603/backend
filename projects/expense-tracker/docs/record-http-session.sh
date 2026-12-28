#!/usr/bin/env bash
# Records docs/http-session.md: every request below is sent for real and the answer is written down.
# Needs curl, jq, a running app and an EMPTY database (docker compose down -v && docker compose up -d --wait).
# Usage: docs/record-http-session.sh > docs/http-session.md
set -euo pipefail

BASE="${BASE:-http://localhost:8080}"
TOKEN=""
LANGUAGE=""
BODY="$(mktemp)"
HEADERS="$(mktemp)"
trap 'rm -f "$BODY" "$HEADERS"' EXIT

# call "what this shows" METHOD PATH [JSON]
call() {
  local title="$1" method="$2" path="$3" json="${4-}"
  local args=(-sS -X "$method" -o "$BODY" -D "$HEADERS")
  printf '\n### %s\n\n```http\n%s %s\n' "$title" "$method" "$path"
  if [ -n "$TOKEN" ]; then
    args+=(-H "Authorization: Bearer $TOKEN")
    printf 'Authorization: Bearer <token of %s>\n' "$WHO"
  fi
  if [ -n "$LANGUAGE" ]; then
    args+=(-H "Accept-Language: $LANGUAGE")
    printf 'Accept-Language: %s\n' "$LANGUAGE"
  fi
  if [ -n "$json" ]; then
    args+=(-H "Content-Type: ${TYPE:-application/json}" -d "$json")
    printf 'Content-Type: %s\n\n%s\n' "${TYPE:-application/json}" "$json"
  fi
  curl "${args[@]}" "$BASE$path"
  printf '```\n\n```http\n'
  tr -d '\r' < "$HEADERS" | grep -iE '^(HTTP/|content-type:|location:|www-authenticate:|allow:|accept:)' | sed 's/ *$//'
  if [ -s "$BODY" ]; then
    printf '\n'
    jq 'if type == "object" and has("token") then .token = "<token>" else . end' "$BODY"
  fi
  printf '```\n'
}

section() { printf '\n## %s\n' "$1"; }

login() {
  WHO="$1"
  TOKEN="$(curl -sS "$BASE/api/auth/login" -H 'Content-Type: application/json' \
    -d "{\"email\": \"$1\", \"password\": \"$2\"}" | jq -r .token)"
}

cat <<'INTRO'
# A real session with the API

Recorded by `docs/record-http-session.sh` against the app and an empty `postgres:19`. JSON answers are indented for
reading, tokens are replaced by `<token>`, and headers that do not matter here are left out. The people are made up.
INTRO

section "Before signing in"
call "The app is alive" GET /actuator/health
call "No token: 401, and the body is empty" GET /api/expenses
call "Register" POST /api/auth/register '{"email": "lan@example.com", "password": "correct horse battery"}'
call "Register with two invalid fields" POST /api/auth/register '{"email": "lan", "password": "short"}'
call "Register the same email again (capital letters do not matter)" POST /api/auth/register '{"email": "LAN@example.com", "password": "another password"}'
call "A password of 40 letters that takes more than 72 bytes" POST /api/auth/register '{"email": "minh@example.com", "password": "ậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậậ"}'
call "Log in" POST /api/auth/login '{"email": "lan@example.com", "password": "correct horse battery"}'
call "Wrong password" POST /api/auth/login '{"email": "lan@example.com", "password": "not my password"}'
call "An email that has no account gets the same answer" POST /api/auth/login '{"email": "nobody@example.com", "password": "not my password"}'

section "Categories"
login lan@example.com "correct horse battery"
call "Create a category" POST /api/categories '{"name": "Food"}'
call "Create another one" POST /api/categories '{"name": "Coffee"}'
call "The same name again" POST /api/categories '{"name": "Food"}'
call "List my categories" GET /api/categories

section "Expenses"
call "Create an expense" POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 1}'
call "Create an expense without a category" POST /api/expenses '{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}'
call "One in the other category" POST /api/expenses '{"spentOn": "2026-12-21", "note": "Ca phe sua da", "amount": 29000, "categoryId": 2}'
call "One in another month" POST /api/expenses '{"spentOn": "2026-11-30", "note": "Bun cha", "amount": 50000, "categoryId": 1}'
call "Get one" GET /api/expenses/1
call "List everything, newest first" GET /api/expenses
call "Only December" GET '/api/expenses?month=2026-12'
call "Only December, only Food" GET '/api/expenses?month=2026-12&categoryId=1'
call "Two per page, second page" GET '/api/expenses?page=1&size=2'
call "Change one (PUT sends every field)" PUT /api/expenses/1 '{"spentOn": "2026-12-20", "note": "Pho bo, large", "amount": 60000, "categoryId": 1}'
call "Report for December" GET '/api/reports/monthly?month=2026-12'
call "Delete one" DELETE /api/expenses/4
call "It is gone" GET /api/expenses/4

section "Requests with mistakes"
call "Three invalid fields at once" POST /api/expenses '{"note": " ", "amount": -5}'
call "The amount is missing" POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo"}'
LANGUAGE="vi"
call "The same request from a client that asks for Vietnamese" POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo"}'
LANGUAGE=""
call "A date in the future" POST /api/expenses '{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}'
call "A date that does not exist" POST /api/expenses '{"spentOn": "2026-02-30", "note": "Pho bo", "amount": 45000}'
call "An amount written as text with dots" POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": "45.000"}'
call "Broken JSON" POST /api/expenses '{"spentOn": "2026-12-20", '
call "A category that does not exist" POST /api/expenses '{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000, "categoryId": 999}'
TYPE="text/plain"
call "The wrong content type" POST /api/expenses 'Pho bo 45000'
TYPE=""
call "A page that is too large" GET '/api/expenses?size=1000'
call "Not a month" GET '/api/expenses?month=december'
call "The report without a month" GET /api/reports/monthly
call "Not a number in the path" GET /api/expenses/abc
call "A method that this path does not have" DELETE /api/categories
call "A path that does not exist" GET /api/nothing

section "Another person"
TOKEN=""
call "Minh registers" POST /api/auth/register '{"email": "minh@example.com", "password": "a password for minh"}'
login minh@example.com "a password for minh"
call "Minh has no expenses yet" GET /api/expenses
call "Minh asks for an expense of Lan: 404, as if it did not exist" GET /api/expenses/1
call "Minh tries to change it" PUT /api/expenses/1 '{"spentOn": "2026-12-20", "note": "Mine now", "amount": 1}'
call "Minh tries to delete it" DELETE /api/expenses/1
call "Minh tries to use a category of Lan" POST /api/expenses '{"spentOn": "2026-12-20", "note": "Tra da", "amount": 3000, "categoryId": 1}'

section "Merging two categories"
login lan@example.com "correct horse battery"
call "Merge Coffee into Food" POST /api/categories/2/merge-into/1
call "Coffee is gone" GET /api/categories
call "Its expense is now in Food" GET /api/expenses/3
call "Merge a category into itself" POST /api/categories/1/merge-into/1

section "Tokens"
TOKEN="${TOKEN%????}abcd"
call "Somebody changed the last letters of the token" GET /api/expenses
