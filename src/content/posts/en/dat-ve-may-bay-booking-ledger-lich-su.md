---
title: "Airline booking: away/return directions, a double-entry ledger and change history"
description: "Airline case study, part 3: splitting a booking into directions and money lines, storing money properly, tickets and passengers, a double-entry ledger with a balance constraint in PostgreSQL, optimistic locking with a version column and a booking_history table, and other ways to keep history."
date: 2026-11-18
area: database
level: senior
kind: practice
series: backend-advanced
tags: [line-items, double-entry-ledger, money-modeling, optimistic-locking, audit-history]
---

> **Airline booking database** series: [1. Flights, seats and overbooking](/en/posts/thiet-ke-database-dat-ve-may-bay) · [2. Holding seats under concurrency](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · **3. Bookings, ledger and history**

This part handles **the order and the money**: a multi-passenger round-trip booking, a double-entry ledger that checks its own balance, and v2's `version` + `booking_history` pattern that prevents lost writes. Every DDL statement and scenario was run on PostgreSQL 16. Read first: [part 1](/en/posts/thiet-ke-database-dat-ve-may-bay) (the `flight` and `seat_availability` tables) and [BigDecimal and money](/en/posts/wrapper-bigdecimal-va-string) (why not `double`).

:::summary
- Booking = header + directions (`booking_direction`) + money lines (`booking_line`), like an invoice with line items.
- Money is a `bigint` in the minor unit plus a currency code; the VAT rounding rule lives in **one** place.
- `total_amount` on the header is deliberate denormalization, guarded by a CHECK and a reconciliation query.
- Ledger: each transaction ≥ 2 entries summing to zero, append-only; a deferred constraint trigger enforces it at COMMIT.
- A multi-row `entry` table instead of debit/credit columns, because a payout net of fees has three legs.
- Optimistic locking: `UPDATE ... WHERE version = ?` + a history row in the same transaction; trap: bulk UPDATEs bypass `@Version`.
- Optimistic locking suits bookings, not the seat counter (retry storm).

**Picture it:** the booking is an invoice; the ledger is a book written in ink: only add lines, fix mistakes with a reversing line, every page sums to zero.
:::

::::sheet
### A booking has three levels
Like an invoice with line items: a **header** `booking`, one `booking_direction` per leg, one `booking_line` per money item. Refunding the return leg means finding the `RETURN` direction.

```mermaid
flowchart TD
  B["booking: total, status, version"] --> D1["direction AWAY"]
  B --> D2["direction RETURN"]
  D1 --> L1["lines: fare, fee, VAT"]
  D2 --> L2["lines: fare, fee, VAT"]
  D1 --> T["ticket: one per passenger"]
```

### Storing money properly
Money is a `bigint` in the **minor unit** plus a currency code: 1,500,000 VND is `1500000`, USD is stored in cents. Never `float`/`double`.

- VAT rounded per line differs from VAT on the total: off by 1
- Settle **one** rounding rule, written in one place
- `total_amount` on the header: deliberate denormalization
- Guard the total with a CHECK and a reconciliation query

### The double-entry ledger
Each transaction has **≥ 2 entries** summing to zero (debit positive, credit negative), **append-only**; mistakes get a reversing transaction.

| Event | Entries |
| --- | --- |
| Customer pays 6,820,000 VND | Dr GATEWAY_CLEARING / Cr CUSTOMER_PREPAID |
| Payout net of 1.1% fee | Dr BANK, Dr GATEWAY_FEE / Cr GATEWAY_CLEARING |
| Flight has flown | Dr CUSTOMER_PREPAID / Cr REVENUE |

### The DB enforces balance
A CHECK only sees one row. PostgreSQL uses a **constraint trigger deferred** to COMMIT; a non-zero sum rolls back the whole transaction.

```sql
CREATE CONSTRAINT TRIGGER entry_balanced
  AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_txn_balanced();
-- MySQL: check in code + reconcile
```

### Optimistic locking and history
Many sources edit a booking (customer, IPN, job, call centre). Every write carries **`WHERE version = ?`**, then writes `booking_history` in the same transaction.

| | Optimistic locking |
| --- | --- |
| Booking | Fits: two editors at once is rare |
| Seat counter on a hot flight | Harmful: retry storm |
| Bulk UPDATE, manual script | Bypasses `@Version` and history |

### Remember
- A multi-row `entry` table, since a payout net of fees has three legs.
- Name it `ledger_transaction`, not the keyword `transaction`.
- `UNIQUE (booking_id, version)` on history adds another guard.
- One booking flow: TX1 at checkout, TX2 when the IPN says paid.
### Interview points
- Why not store money as double? → Binary, 0.1 + 0.2 ≠ 0.3, errors accumulate.
- How does optimistic locking work? → `WHERE version = ?`; 0 rows means someone wrote first.
- Why not just debit/credit columns? → Real transactions have more than two legs.
### Common mistakes
- A bulk UPDATE to `EXPIRED` that skips the version bump and history.
- Leaving ID card and passport numbers as plain text in `passenger`.
- Optimistic locking on the seat counter: retries grow quadratically.
::::

## 1. A booking is not one row

**Key idea:** v1 crammed everything into one `booking` table; v2 splits it into three levels so each direction has its own money, tickets and status.

```mermaid
erDiagram
    BOOKING ||--|{ BOOKING_DIRECTION : "1 or 2 directions"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "fare, fees, VAT"
    BOOKING_DIRECTION }o--|| FLIGHT : "flies on"
    BOOKING_DIRECTION ||--o{ TICKET : "one ticket per passenger"
    BOOKING ||--|{ BOOKING_PASSENGER : ""
    PASSENGER ||--o{ BOOKING_PASSENGER : ""
    PASSENGER ||--o{ TICKET : ""
```

| Table | Holds | Used for |
| --- | --- | --- |
| **booking** (the header) | Who booked, status, total at checkout, payment deadline, version | Lists, payment |
| **booking_direction** | One row per direction (`AWAY`, `RETURN`), flight, subtotal | Refunding the return: find `RETURN` |
| **booking_line** | Fare (unit price × passengers), fees, VAT | Fee report: sum `FEE` lines; invoice reads the `VAT` line |

::::deep[DDL for booking, booking_direction, booking_line and fixes to v2]
```sql
CREATE TABLE booking (
  booking_id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_code    char(6)     NOT NULL UNIQUE,          -- booking reference (PNR) given to the customer
  user_id         bigint      NOT NULL,
  request_id      text        NOT NULL,                 -- idempotency key generated by the client
  status          text        NOT NULL DEFAULT 'PENDING_PAYMENT'
                  CHECK (status IN ('PENDING_PAYMENT', 'PAID', 'TICKETED', 'CANCELLED', 'EXPIRED')),
  voucher_code    text,
  ticket_amount   bigint      NOT NULL CHECK (ticket_amount >= 0),
  fee_amount      bigint      NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  vat_amount      bigint      NOT NULL DEFAULT 0 CHECK (vat_amount >= 0),
  discount_amount bigint      NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount    bigint      NOT NULL,
  currency        char(3)     NOT NULL DEFAULT 'VND',
  checkout_at     timestamptz NOT NULL DEFAULT now(),
  expires_at      timestamptz NOT NULL,                 -- payment deadline
  paid_at         timestamptz,
  extra_data      jsonb       NOT NULL DEFAULT '{}',
  version         int         NOT NULL DEFAULT 1,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id),
  CHECK (total_amount = ticket_amount + fee_amount + vat_amount - discount_amount),
  CHECK ((status IN ('PAID', 'TICKETED')) = (paid_at IS NOT NULL))
);

CREATE TABLE booking_direction (
  bd_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id      bigint   NOT NULL REFERENCES booking,
  direction       smallint NOT NULL CHECK (direction IN (0, 1)),   -- 0 = AWAY, 1 = RETURN
  flight_id       bigint   NOT NULL REFERENCES flight,
  subtotal_amount bigint   NOT NULL,
  UNIQUE (booking_id, direction)
);

CREATE TABLE booking_line (
  bl_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bd_id           bigint NOT NULL REFERENCES booking_direction,
  type            text   NOT NULL CHECK (type IN ('TICKET', 'FEE', 'VAT')),
  description     text   NOT NULL,

  unit_amount     bigint NOT NULL,
  quantity        int    NOT NULL CHECK (quantity > 0),
  subtotal_amount bigint NOT NULL,
  CHECK (subtotal_amount = unit_amount * quantity)
);
```

Differences from v2:

- `UNIQUE (user_id, request_id)`: a sample homestay project has a `request_id` but **no unique constraint**, so retries create duplicate bookings (see [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan)).
- v2 has a `discount_count` column, almost certainly meant as the discount amount; here it's `discount_amount`.
- v2 has both a `bd_id` column on `ticket` and a `bd_ticket` join table. A ticket belongs to exactly one direction, so the foreign key is enough; the join table is a second source of truth for the same relationship.

:::tradeoff[An AWAY/RETURN direction column or a leg number]{level=senior}
- **`direction` 0/1** as in v2: matches the "one-way or round trip" product, `UNIQUE (booking_id, direction)` blocks a booking with two outbound directions, and "the return leg" is a trivial query.
- **`leg_no` 1..n**: stretches to multi-city itineraries (Hanoi → Da Nang → Saigon → Hanoi) with no schema change, but loses the meaning "this is the return" (inferred from airports), and round-trip fare rules have to be redefined.
- Connecting flights are another matter: one direction made of several **segments**, which needs a `booking_segment` table under `booking_direction`.

Choose `direction` when you sell only one-way and round trips; choose `leg_no` + segments if multi-city is coming. Changing later is expensive because reports and refund rules depend on it, so ask product before you commit.
:::
::::

### 1.1. Storing money

A `bigint` in the **minor unit** plus a `currency` column: 1,500,000 VND is `1500000`, USD is stored in cents; never `float`/`double`.

:::pitfall[The sum of rounded VAT lines differs from the VAT of the total]{level=senior}
10% VAT on three lines of 333,333 VND: rounding per line gives 99,999, rounding the total gives 100,000, and reconciliation is off by one dong every day. Settle **one rule** in **one place** and store the rounded results in `booking_line`.
:::

::::deep[Minor units, Java types and the VAT mismatch in detail]
- VND has 0 decimal places under ISO 4217. `numeric` works too, but integers are simpler. In Java that's `long`, or `BigDecimal` when you multiply by rates.
- The mismatch: 33,333 × 3 = 99,999, while the VAT of the 999,999 total is 100,000. It makes `total = ticket + fee + vat` disagree with the sum of the lines; reconciliation against the gateway and the e-invoice reports a mismatch.
- The rule to settle: VAT per line or on the total, which rounding mode, which line absorbs the difference. The lines are the source of truth; the header is just their sum, guarded by a CHECK and a reconciliation query.
::::

### 1.2. Storing the total on the header: deliberate denormalization

`booking.total_amount` can be computed from `booking_line` but is stored anyway: it's **the figure locked in at checkout**, sent to the gateway, unchanged when the price list changes. The cost is two sources that can drift, so run a periodic reconciliation:

```sql
SELECT b.booking_id, b.total_amount, sum(bl.subtotal_amount) AS lines_total
FROM   booking b
JOIN   booking_direction bd USING (booking_id)
JOIN   booking_line bl USING (bd_id)
GROUP  BY b.booking_id, b.total_amount
HAVING b.total_amount <> sum(bl.subtotal_amount);
-- expected: 0 rows
```

::::deep[Reducing the risk of drift]
Booking lists and reports read the header without joining and summing. A single code path that creates bookings computes lines, then header, in one transaction; the header's internal CHECK enforces `total_amount = ticket_amount + fee_amount + vat_amount - discount_amount`. When to break normalization in general: [Database normalization](/en/posts/database-phan-2).
::::

## 2. Passengers and tickets

**Key idea:** the ticket repeats `flight_id` on purpose so a unique index can block selling one seat twice.

| Table | Meaning | Key constraint |
| --- | --- | --- |
| `passenger` | **The person travelling**, not an account | Linked to bookings via `booking_passenger` |
| `ticket` | One passenger on one direction | `UNIQUE (bd_id, passenger_id)` |
| `ticket.flight_id` | Repeated though derivable via `bd_id → booking_direction.flight_id` | **Partial unique index** on `(flight_id, seat_code)` for active tickets |

It's the last line of defence when the seat-holding code has a bug.

::::deep[DDL for passenger, booking_passenger, ticket]
- One person can book for the whole family.
- The `char(13)` ticket number is a 3-digit airline code + a 10-digit serial.
- A partial index only holds rows matching a condition. Tested: a second ticket for the same seat is rejected; once the first becomes `VOID`, the seat can be issued again normally.
```sql
CREATE TABLE passenger (
  passenger_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name     text     NOT NULL,
  nationality   char(2)  NOT NULL,          -- ISO 3166-1 alpha-2
  document_no   text     NOT NULL,          -- national ID / passport: sensitive personal data
  date_of_birth date     NOT NULL,
  gender        smallint NOT NULL CHECK (gender IN (0, 1, 2, 9)),   -- ISO 5218
  phone         text,
  email         text
);

CREATE TABLE booking_passenger (
  booking_id   bigint NOT NULL REFERENCES booking,
  passenger_id bigint NOT NULL REFERENCES passenger,
  PRIMARY KEY (booking_id, passenger_id)
);
CREATE INDEX booking_passenger_pax_idx ON booking_passenger (passenger_id);

CREATE TABLE ticket (
  ticket_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_no    char(13)    NOT NULL UNIQUE,   -- 3-digit airline code + 10-digit serial
  status       text        NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED', 'USED', 'VOID', 'REFUNDED')),
  booking_id   bigint      NOT NULL REFERENCES booking,
  bd_id        bigint      NOT NULL REFERENCES booking_direction,
  flight_id    bigint      NOT NULL REFERENCES flight,
  passenger_id bigint      NOT NULL REFERENCES passenger,
  seat_code    text,
  issued_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bd_id, passenger_id)                 -- one ticket per passenger per direction
);
CREATE UNIQUE INDEX ticket_one_seat_idx ON ticket (flight_id, seat_code)
  WHERE seat_code IS NOT NULL AND status IN ('ISSUED', 'USED');
```

`gender` uses ISO 5218 codes (0 unknown, 1 male, 2 female, 9 not applicable), as v2's `SMALLINT` suggests; numeric codes are more stable than strings when display languages change.
::::

:::pitfall[Passengers' identity documents sitting in plain text]{level=senior}
National ID and passport numbers and dates of birth are sensitive data (Decree 13/2023, GDPR). At minimum: encrypt the column with keys in a KMS, mask it in logs, restrict read access.
:::

::::deep[Protecting passenger data]
Stored as plain text, they end up in every backup, reporting replica and slow-query log. Beyond column encryption: delete or anonymize after a retention period; if you need lookups, add a salted hash column. Decree 13/2023 applies in Vietnam, GDPR in Europe.
::::

## 3. Money: transactions and a double-entry ledger

**Key idea:** v1 only had a `transaction` table with `amount`, `method` and `fee`; v2 adds a double-entry `entry` table.

### 3.1. The principle

Each **transaction** has ≥ 2 **entries** summing to zero (debits positive, credits negative). Never edit or delete; fix mistakes with a reversing transaction. A balance is the sum of entries.

| Event | Entries |
| --- | --- |
| Customer pays 6,820,000 VND through the gateway | Debit `GATEWAY_CLEARING` 6,820,000 / Credit `CUSTOMER_PREPAID` 6,820,000 |
| Gateway pays out after a 1.1% fee (75,020) | Debit `BANK` 6,744,980, Debit `GATEWAY_FEE` 75,020 / Credit `GATEWAY_CLEARING` 6,820,000 |
| Refund of the return leg, 3,410,000 | Debit `CUSTOMER_PREPAID` 3,410,000 / Credit `GATEWAY_CLEARING` 3,410,000 |
| Flight has flown | Debit `CUSTOMER_PREPAID` / Credit `REVENUE` |

The second row has **three** legs (bank, fee, gateway), so you need an `entry` table instead of `debit_acc` and `credit_acc` columns.

::::deep[The five ledger accounts]
| Account | Type | Meaning |
| --- | --- | --- |
| `GATEWAY_CLEARING` | Asset | Money the payment gateway holds for us, not yet paid out to the bank |
| `BANK` | Asset | Money in the airline's bank account |
| `CUSTOMER_PREPAID` | Liability | Money customers paid for flights not yet flown (unearned revenue) |
| `GATEWAY_FEE` | Expense | Payment gateway fees |
| `REVENUE` | Revenue | Recognized once the flight has flown |
::::

### 3.2. Schema and the balance constraint

Three tables: `account`, `ledger_transaction` (unique `external_ref`: each gateway transaction is booked once) and `entry` (signed amount). The database enforces two invariants:

```sql
-- The entries of each transaction must sum to zero, checked at COMMIT
CREATE FUNCTION check_txn_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT coalesce(sum(amount), 0) FROM entry WHERE txn_id = NEW.txn_id) <> 0 THEN
    RAISE EXCEPTION 'ledger transaction % is not balanced', NEW.txn_id;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER entry_balanced
  AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_txn_balanced();

-- Entries can only be added, never updated or deleted
CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'entries are append-only; post a reversing transaction instead';
END $$;
CREATE TRIGGER entry_append_only BEFORE UPDATE OR DELETE ON entry
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
```

Tested: a transaction with a single +100 entry **fails at COMMIT**; `UPDATE entry` is blocked; a duplicate `external_ref` is rejected.

::::deep[The ledger_transaction and entry tables, recording a payment, and test results]
`account` holds code, type, currency; `ledger_transaction` holds type, booking, `external_ref`; `entry` holds transaction, account, signed amount. The single-entry transaction still INSERTs; only COMMIT fails.

The table is `ledger_transaction`, not `transaction` as in v2: `TRANSACTION` is an SQL keyword, and in code "transaction" already means a database transaction. The clash causes confusion in logs and reviews.
```sql
CREATE TABLE ledger_transaction (
  txn_id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type           text   NOT NULL CHECK (type IN ('PAYMENT', 'REFUND', 'SETTLEMENT')),
  booking_id     bigint REFERENCES booking,
  amount         bigint NOT NULL CHECK (amount > 0),
  payment_method text,                         -- CARD, DWALLET, VNPAY...
  external_ref   text,                         -- transaction id on the gateway / bank side
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (type, external_ref)                  -- a gateway transaction is booked only once
);

CREATE TABLE entry (
  entry_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  txn_id     bigint NOT NULL REFERENCES ledger_transaction,
  account_id bigint NOT NULL REFERENCES account,
  amount     bigint NOT NULL CHECK (amount <> 0),   -- debit > 0, credit < 0
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entry_txn_idx ON entry (txn_id);
CREATE INDEX entry_account_idx ON entry (account_id, created_at);
```

Recording a payment:

```sql
BEGIN;
WITH t AS (
  INSERT INTO ledger_transaction (type, booking_id, amount, payment_method, external_ref)
  VALUES ('PAYMENT', :bookingId, 6820000, 'VNPAY', :gatewayTxnNo)
  RETURNING txn_id)
INSERT INTO entry (txn_id, account_id, amount)
SELECT t.txn_id, a.account_id, x.amount
FROM   t,
       (VALUES ('GATEWAY_CLEARING', 6820000), ('CUSTOMER_PREPAID', -6820000)) x(code, amount)
JOIN   account a ON a.account_code = x.code;
COMMIT;
```

The error when an unbalanced transaction commits: `ledger transaction 2 is not balanced`. After a payment, a payout and a refund of the return leg, the whole ledger still sums to zero, and `GATEWAY_CLEARING` is at −3,410,000: the gateway refunded on the airline's behalf and will deduct it from the next payout.
::::

:::til[A DEFERRABLE constraint trigger can check a multi-row invariant at COMMIT]{level=senior}
A CHECK only sees one row; a deferred trigger runs at COMMIT, once all entries are in, and a non-zero sum rolls back the whole transaction. MySQL has none, so you reconcile with `GROUP BY txn_id HAVING sum(amount) <> 0`.
:::

With fees or revenue splits, use an entries table from day one.

::::deep[Comparison details and technical columns]
PostgreSQL syntax: `CREATE CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED`.

:::tradeoff[Debit/credit columns on the transaction or a separate entries table]{level=senior}
| Approach | Fits when | Cost |
| --- | --- | --- |
| `debit_acc`, `credit_acc`, `amount` on one row | A wallet moving money between two people | Can't express more legs |
| A multi-row `entry` table | Fees, partial refunds, revenue splits | You guarantee balance yourself |
| **Stored balances** on `account` | User accounts | `GATEWAY_CLEARING` becomes a hot row |

With fees, partial refunds or revenue splits, use an entries table from day one; switching later means rewriting every report.
:::

- MySQL has no deferred constraints or triggers: check in code before committing (insert all entries in one multi-row INSERT) and periodically run a reconciliation query.
- Two columns (v2's `transaction` table): simple, balanced by construction.
- The `entry` table (v2's "Entry: double-entry" item): multi-legged transactions such as payouts net of fees, revenue shares with partners, taxes; a balance is `sum(amount)` over one table.
- Stored balances give fast reads, but busy accounts become a hot row just like the seat counter; system accounts are usually computed per period.
- The `entry` table is append-only, so it needs neither `updated_at` nor `version`; `booking` needs both. Which technical columns suit which kind of table, with the table template applied to this very schema: [The data modeling process and table templates](/en/posts/quy-trinh-data-modeling-va-table-template).
::::

## 4. Optimistic locking and booking_history

**Key idea:** every write carries `WHERE version = <read value>`; zero rows changed means someone wrote first.

The customer, the IPN (moving to `PAID`), the expiry job (`EXPIRED`) and the call centre all edit bookings; without a version, one silently overwrites another.

| Step | What |
| --- | --- |
| 1 | Read the booking and see `version = 1` |
| 2 | Compute the new state with `version = 2` |
| 3 | `UPDATE ... SET version = 2 WHERE booking_id = ? AND version = 1`; 0 rows: re-read or report a conflict |
| 4 | Insert a snapshot of version 2 into `booking_history`, **same transaction** |

```sql
CREATE TABLE booking_history (
  his_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id   bigint      NOT NULL,
  version      int         NOT NULL,
  status       text        NOT NULL,
  total_amount bigint      NOT NULL,
  paid_at      timestamptz,
  snapshot     jsonb       NOT NULL,          -- the whole booking row at this version
  changed_by   text        NOT NULL,          -- 'user:42', 'ipn:vnpay', 'job:expire'
  changed_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, version)
);

-- Steps 3 and 4 in one statement: history is written only when the UPDATE actually happens
WITH u AS (
  UPDATE booking
  SET    status = 'PAID', paid_at = now(), version = version + 1, updated_at = now()
  WHERE  booking_id = :id AND version = :expectedVersion AND status = 'PENDING_PAYMENT'
  RETURNING *)
INSERT INTO booking_history (booking_id, version, status, total_amount, paid_at, snapshot, changed_by)
SELECT booking_id, version, status, total_amount, paid_at, to_jsonb(u), 'ipn:vnpay' FROM u;
```

Tested: the IPN moves the booking to version 2; a "slow writer" still holding version 1 gets `UPDATE 0`.

::::deep[Detailed test results]
System operations (the IPN) re-read and retry; a user editing stale data gets a 409.

The booking is created at version 1 (history has version 1), the IPN moves it to `PAID` at version 2 (history has version 2). The slow writer runs `UPDATE ... WHERE version = 1` and gets `UPDATE 0`. `UNIQUE (booking_id, version)` on the history adds a layer: two writes of the same version can't both get through.
::::

With JPA in Spring Boot 3, steps 1–3 are `@Version`:

```java
@Entity
@Table(name = "booking")
class Booking {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long bookingId;

    @Enumerated(EnumType.STRING)
    private BookingStatus status;

    @Version                      // Hibernate adds "AND version = ?" and increments it
    private int version;

    void markPaid(Instant at) {
        if (status != BookingStatus.PENDING_PAYMENT) throw new IllegalStateException("not payable: " + status);
        status = BookingStatus.PAID;
        paidAt = at;
    }
    // ...
}
```

A conflict throws `ObjectOptimisticLockingFailureException`: the IPN retries, the user gets `409 Conflict`. The Java wasn't run; the equivalent SQL was.

:::pitfall[Bulk UPDATEs in JPQL or SQL don't bump the version or write history]{level=senior}
`@Modifying @Query("update Booking b set b.status = 'EXPIRED' where ...")` or a manual fix-up script bypasses the persistence context: **no version bump**, no `booking_history` row. Write `version = version + 1` and the history yourself, or use a database trigger.
:::

:::pitfall[Optimistic locking on the seat counter creates a retry storm]{level=mid}
Hundreds of requests read version 57 and only one wins; retries grow with the square of the contenders. Use a conditional UPDATE `booked + q <= sell_limit` ([part 2](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)).
:::

::::deep[Why bookings fit and the seat counter doesn't]
`@Version` only works when the entity goes through the persistence context. A bulk UPDATE that skips the bump lets a request holding the old version overwrite the status the job just set, and the history has holes.

Optimistic locking suits bookings because two people editing the same booking is rare. On the seat counter of a flight that's selling out, the rest retry and again only one wins, so CPU and the connection pool run out before the seats do. Highly contended rows don't go through a version. For bulk UPDATEs, writing history with a trigger means no write path slips through.
::::

::::deep[Comparing ways to keep history: code, trigger, Envers, CDC, event sourcing]
:::tradeoff[Where to write history: application code, a trigger, Envers, CDC or event sourcing]{level=senior}
| Approach | Pros | Cons |
| --- | --- | --- |
| Application code (the v2 pattern) | Explicit, carries business context (`changed_by`, reason) | Any write path that forgets to call it loses history; bulk UPDATEs and manual scripts bypass it |
| Database trigger | No write path slips through, even manual SQL; the actor is passed via `SET LOCAL app.actor` | Logic hidden in the DB, hard to test; adds time to every write |
| Hibernate Envers | Almost no code to write | Only sees changes made through JPA; audit tables in Envers's format |
| CDC (Debezium reading the WAL/binlog) | Doesn't touch the write path, captures every change, ships it to a separate store | More infrastructure; loses the "who and why" unless written alongside |
| Event sourcing | History is the source of truth; rebuild any past state | Changes the whole programming model, complex queries; far too heavy for one booking table |

For bookings, the pragmatic choices are a trigger (tested: the expiry job sets `SET LOCAL app.actor = 'job:expire-bookings'` and the trigger records exactly that actor in the history) or application code with mandatory tests for every write path. History tables grow fast, so partition them by month and set a retention policy.
:::
::::

## 5. Putting it together: the two transactions of a booking

**Key idea:** TX1 at checkout, TX2 when the IPN reports payment; tickets and email go through an outbox.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Booking service
    participant DB as PostgreSQL
    participant PG as Payment gateway
    C->>S: POST /bookings (request_id, outbound, return, 2 passengers)
    S->>S: price, VAT, fees (outside the transaction)
    S->>DB: TX1: INSERT booking, directions, lines, passengers, hold seats, history v1
    DB-->>S: COMMIT
    S-->>C: booking_code, total, payment deadline
    C->>PG: pay
    PG->>S: successful IPN
    S->>DB: TX2: UPDATE booking version+1 PAID, history v2, seats HELD→BOOKED, ledger
    DB-->>S: COMMIT
    S->>DB: outbox: issue tickets, send email (processed after commit)
```

| Transaction | Contains |
| --- | --- |
| **TX1 (checkout)** | A booking with `UNIQUE (user_id, request_id)`, two directions, the lines, seat holds for both directions, history v1 |
| **TX2 (paid)** | UPDATE with version and status conditions, history, seats to `BOOKED`, ledger |

::::deep[Test results and the outbox]
- TX1: seat holds for both directions both succeed or both roll back. Tested: all 4 seats held for 2 passengers × 2 directions, and the 6,820,000 header matches the sum of the lines.
- TX2: all or nothing.
- The outbox (a table of work to do, processed after commit) handles ticket issuing and emails, outside TX2. The IPN flow, signatures and late IPNs: [the payment gateway integration post](/en/posts/tich-hop-cong-thanh-toan-vnpay).
::::

## 6. Indexes for bookings and money

**Key idea:** most of these are foreign-key indexes, because PostgreSQL doesn't create them (see [part 1](/en/posts/thiet-ke-database-dat-ve-may-bay)).

| Query | Index |
| --- | --- |
| My bookings, newest first | `booking (user_id, created_at DESC)` |
| Booking expiry job | Partial `booking (expires_at) WHERE status = 'PENDING_PAYMENT'` |
| Directions, lines and tickets of a booking | `booking_direction (booking_id)` (already covered by `UNIQUE (booking_id, direction)`), `booking_line (bd_id)`, `ticket (booking_id)` |
| Passenger list of a flight | `booking_direction (flight_id)`, partial `ticket (flight_id, seat_code)` |
| Ledger account statement | `entry (account_id, created_at)` |
| Entries of a transaction, a booking's transactions | `entry (txn_id)`, `ledger_transaction (booking_id)` |

## Exercises

### Exercise 1: Refunding one direction

Task: a round-trip booking for 2 passengers, 6,820,000 VND in total (3,410,000 per direction), already paid. The customer cancels the return leg before departure and gets a full refund. List the data changes.

::::deep[Solution to exercise 1]
In one transaction:

1. `ticket` rows of the `RETURN` direction: `status = 'REFUNDED'` (the partial unique index releases the seats for others).
2. `seat_availability` of the return flight: both seats back to `AVAILABLE` (or `booked = booked - 2` with a counter).
3. A `REFUND` `ledger_transaction` with the gateway's refund id as `external_ref`, with entries Debit `CUSTOMER_PREPAID` 3,410,000 / Credit `GATEWAY_CLEARING` 3,410,000.
4. `booking`: `version + 1`, status stays `TICKETED` (the outbound leg is still valid), history written with `changed_by = 'agent:...'` and the reason in `extra_data`.

Don't touch `booking_line` or `total_amount`: they're the price that was sold. The refunded amount is read from the ledger. A senior would add: calling the gateway's refund API is an external call outside the transaction; record the refund as pending, call the gateway with an idempotency key, update when the result arrives.
::::

### Exercise 2: Ledger reconciliation queries

Task: write queries that detect (a) unbalanced transactions; (b) paid bookings without a `PAYMENT` transaction.

::::deep[Solution to exercise 2]
```sql
-- (a) also works on MySQL, which has no constraint triggers
SELECT txn_id, sum(amount) FROM entry GROUP BY txn_id HAVING sum(amount) <> 0;

-- (b)
SELECT b.booking_id FROM booking b
WHERE b.status IN ('PAID', 'TICKETED')
  AND NOT EXISTS (SELECT 1 FROM ledger_transaction t WHERE t.booking_id = b.booking_id AND t.type = 'PAYMENT');
```

Run them daily and alert on any non-empty result. This is the "internal" side of reconciliation; matching against the gateway's statement is in [the payment gateway integration post](/en/posts/tich-hop-cong-thanh-toan-vnpay).
::::

### Exercise 3: Keep coding the booking feature

Task: implement `POST /bookings` for multi-passenger round trips with Spring Boot 3 on this schema.

::::deep[Solution to exercise 3 (outline)]
- `PricingService` computes the lines outside the transaction (returning an immutable record).
- `BookingService.checkout` with `@Transactional`: insert the booking (catch `DuplicateKeyException` on `(user_id, request_id)` and return the existing booking), the directions, the lines, hold seats for both directions ([part 2](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)), history v1.
- Return `201` with `booking_code`, `total_amount`, `expires_at`.
- Test with Testcontainers: the same `request_id` returns the same booking; 50 threads fighting over the last 10 seats never share a seat; the header equals the sum of the lines.
::::

## Remember

- [ ] Why a booking splits into header, directions, lines; which tables change on a one-direction refund.
- [ ] Which type stores money; why per-line VAT differs from VAT on the total.
- [ ] Entries for a payment, a payout net of fees, a refund; why you need an `entry` table.
- [ ] How PostgreSQL enforces "sums to zero", and what MySQL does instead.
- [ ] Optimistic locking fits bookings, hurts the seat counter and bulk UPDATEs.
- [ ] The ticket repeats `flight_id` so an index blocks double-selling a seat.

## Useful phrases for interviews

- "A booking is a header with directions and line items, like an invoice, so each leg can be priced and refunded on its own."
- "We store money as a bigint in the currency's minor unit, together with the currency code."
- "The total on the header is deliberate denormalization: it's the amount we sent to the gateway, and a reconciliation query checks it against the lines."
- "Every money movement is a double-entry transaction whose entries sum to zero, and entries are append-only."
- "On PostgreSQL a deferred constraint trigger enforces the balance at commit; on MySQL we check it in code and reconcile daily."
- "Booking updates use optimistic locking with a version column, and the history row is written in the same transaction."
- "Bulk updates bypass @Version, so jobs bump the version themselves or history comes from a trigger."
- "I wouldn't use optimistic locking on a hot counter; under heavy contention it turns into a retry storm."
