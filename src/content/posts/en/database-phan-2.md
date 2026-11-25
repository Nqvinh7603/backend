---
title: "Databases: normalization from 1NF to 5NF, and denormalization"
description: "Functional dependencies, the three kinds of anomaly, the normal forms from 1NF, 2NF, 3NF and BCNF up to 4NF and 5NF, and when to denormalize on purpose."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [normalization, functional-dependency, normal-forms, bcnf, denormalization]
---

> **Databases** series: [1. Tables and basic SQL](/en/posts/database) · [2. ERD, joins, GROUP BY](/en/posts/database-erd-join-group-by) · **3. Normalization** · [4. Library exercise](/en/posts/database-bai-tap-thu-vien) · [5. Indexes and query performance](/en/posts/database-phan-3) · [6. Transactions and locking](/en/posts/transaction-isolation-locking)

This post answers **how to split data into tables correctly**, so one fact doesn't live in several places and drift apart. Read [tables and primary keys](/en/posts/database) and [ERDs and foreign keys](/en/posts/database-erd-join-group-by) first; practise with the [library exercise](/en/posts/database-bai-tap-thu-vien) (MySQL 8.4).

:::summary
- Normalization: **every fact stored in one place**, avoiding anomalies on update, insert, delete.
- 1NF one value per cell; 2NF nothing depends on **part** of a composite key; 3NF no **transitive** `PK → X → Y`.
- BCNF: every functional dependency's left side is a superkey.
- 4NF don't combine two **independent** sets; 5NF split only under a **cyclic rule**.
- OLTP stops at 3NF/BCNF; denormalize with measurements and **one source of truth**.
- Trap: the purchase price is a historical snapshot, not duplication.

**Picture it:** each fact is like a phone number in a contact list: written in one place, looked up by key.
:::

::::sheet
### Why normalize
Normalization splits tables so **each fact is stored in one place**. An "everything in one" table causes three **anomalies** (data going wrong on update, insert, delete).

| Anomaly | Example in a merged orders table |
| --- | --- |
| Update | Changing a phone means editing 3 rows |
| Insert | Can't add a product nobody bought yet |
| Delete | Deleting order 1 loses "P2 is Mouse" |

### The normal forms in order
Every normal form is a rule about **functional dependencies** `A → B` (knowing A fixes one B). Each form includes the previous one.

```mermaid
flowchart TD
  A["1NF: one value per cell"] --> B["2NF: depends on the whole key"]
  B --> C["3NF: no transitive PK → X → Y"]
  C --> D["BCNF: left side is always a superkey"]
  D --> E["4NF: no two independent sets"]
  E --> F["5NF: split only with a cyclic rule"]
```

### 2NF and 3NF by example
Non-key columns describe **"the key, the whole key, and nothing but the key"**. When broken, move the repeated facts to their own table.

- 2NF: `product_name` depends only on `product_id`; split out `product`
- 3NF: `emp_id → zip → city`; split out `zip_code`
- Price at purchase in `order_item` is a historical snapshot, fine

### 4NF and 5NF
4NF and 5NF **depend on business rules**; you can't tell from the data. Before splitting, ask: is there a rule linking these columns?

| Table | When to split |
| --- | --- |
| `(emp, skill, language)` | Skills and languages independent: 4NF |
| `(agent, company, product)` | Only with a cyclic rule: 5NF |

### Deliberate denormalization
Normalization optimizes for correct writes, at the cost of joins on read. **Design normalized first**, and denormalize only with measurements.

- Measure: which query is slow, by how much, at what load
- Every copy has **one source of truth** and a sync mechanism
- Record the reason in the migration or an ADR

### Remember
- 2NF only matters for composite keys.
- A table in 3NF may still not be in BCNF.
- A JSON column fits data always read and written whole.
- Update `comment_count` atomically with `c = c + 1`.
### Interview points
- 2NF vs 3NF? → 2NF: partial key dependency; 3NF: transitive dependency.
- When to denormalize? → With measurements, one source of truth, a recorded reason.
- Is price at purchase duplicate data? → No, it's a historical snapshot to keep.
### Common mistakes
- Calling repeated data across rows a 1NF violation (it's 2NF/3NF).
- Splitting a three-column table for 5NF without a cyclic rule.
- Storing `phone1`, `phone2`, `phone3` instead of a child table.
::::

## 1. Why normalize: three kinds of anomaly

**Key idea:** when one fact is stored in many rows, updates, inserts and deletes can all corrupt the data.

| order_id | customer_name | customer_phone | product_id | product_name | qty |
| --- | --- | --- | --- | --- | --- |
| 1 | Lan | 0901 | P1 | Keyboard | 1 |
| 1 | Lan | 0901 | P2 | Mouse | 2 |
| 2 | Lan | 0901 | P1 | Keyboard | 1 |

| Anomaly | In the merged table above |
| --- | --- |
| **Update** | Lan changes her phone: update 3 rows, miss one and the data contradicts itself |
| **Insert** | "Monitor", which nobody bought yet: no `order_id` to put in |
| **Delete** | Delete order 1: lose "P2 is called Mouse" |

### The foundation: functional dependencies

| Concept | Meaning |
| --- | --- |
| **Functional dependency** `A → B` | Knowing A gives **exactly one** B (`product_id → product_name`, `zip_code → city`) |
| **Superkey** | A set of columns that uniquely identifies a row |
| **Candidate key** | A minimal superkey; the PK is the candidate key you pick |
| **Prime attribute** | A column that's part of a candidate key |

```mermaid
flowchart LR
  N1["1NF<br/>atomic values"] --> N2["2NF<br/>no partial<br/>dependency"] --> N3["3NF<br/>no transitive<br/>dependency"] --> BC["BCNF<br/>every determinant<br/>is a candidate key"] --> N4["4NF<br/>no independent<br/>multivalued deps"] --> N5["5NF<br/>no remaining<br/>join dependency"]
```

Each normal form includes the previous one; OLTP systems usually stop at **3NF/BCNF**.

::::deep[More on anomalies and functional dependencies]
- Every normal form is a rule about *which columns may determine which*, so you start by listing the functional dependencies.
- Another delete anomaly: deleting all of a customer's orders loses their phone number.
- A candidate key is a minimal superkey: remove any column and it stops being one.
- OLTP means transaction processing: many small writes. 4NF and 5NF are rare, but senior interviews sometimes ask.
::::

## 2. 1NF: one atomic value per cell

**Key idea:** every cell holds one **atomic** value, no repeating column groups, every row has a key.

| user_id | name | phones |
| --- | --- | --- |
| 1 | Minh | 0901111111, 0902222222 |

Columns `phone1`, `phone2`, `phone3` break it too. The fix is a child table:

```sql
CREATE TABLE app_user (
  id   BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE user_phone (
  user_id BIGINT      NOT NULL,
  phone   VARCHAR(15) NOT NULL,
  PRIMARY KEY (user_id, phone),
  KEY idx_phone (phone),
  FOREIGN KEY (user_id) REFERENCES app_user(id)
);
```

:::tradeoff[JSON/array column vs a child table]{level=mid}
"Atomic" depends on **how you query it**. A `JSON` column or PostgreSQL array fits data always read and written as a whole (UI settings); don't use them when you need constraints, joins, or searches on elements.
:::

::::deep[Repeating groups and "atomic" being relative]
- A repeating group breaks the spirit of 1NF: what about someone with four numbers? Finding "who has 0902..." means `OR`-ing three columns.
- An `address` string is atomic if you only ever print it, but not if you need to filter by province.
- A `JSON` column or array technically breaks 1NF.
::::

## 3. 2NF: no dependency on part of the key

**Key idea:** every non-key column depends on the **whole** primary key; it only matters for composite keys.

Order lines, PK `(order_id, product_id)`:

| order_id | product_id | qty | product_name | unit_price_now |
| --- | --- | --- | --- | --- |
| 10 | P1 | 1 | Keyboard | 1290000 |
| 11 | P1 | 3 | Keyboard | 1290000 |

`product_name` depends only on `product_id`: **a 2NF violation**. The fix: a separate `product(product_id, product_name, unit_price)`; `order_item` keeps only `order_id, product_id, qty`.

:::pitfall[The purchase price in `order_item` is not a 2NF violation]{level=mid}
`unit_price` in `order_item` means "order 10 bought P1 at price X": it depends on the whole key, and you keep it because prices change.
:::

::::deep[2NF with a single-column PK, and the department example]
- `qty` depends on **all** of `(order_id, product_id)`, so it's fine; `product_name` violates 2NF, so the name repeats in every order.
- A 1NF table with a single-column PK is automatically in 2NF.
- A classic example of the same idea: employees keyed by (employee number, department id); the department name depends only on the department id, so it moves out.
- The **price at the time of purchase** is a different fact, not duplication. Telling "duplicated data" apart from "a historical snapshot" shows you understand the business.
::::

## 4. 3NF: no transitive dependencies

**Key idea:** no chain `PK → X → Y` where X isn't a key.

| emp_id | name | zip | city | province |
| --- | --- | --- | --- | --- |
| 1 | Hai | 700000 | Thu Duc | HCMC |
| 2 | Nga | 700000 | Thu Duc | HCMC |

`emp_id → zip` and `zip → city, province`, so `city` and `province` depend on `emp_id` transitively: renaming a city means updating every employee there. The fix: split out `zip_code(zip, city, province)`; keep `employee(emp_id, name, zip)`.

Mnemonic: every non-key column describes *"the key (1NF), the whole key (2NF), and nothing but the key (3NF)"*.

## 5. BCNF: the form that often gets skipped

**Key idea:** every non-trivial functional dependency `X → Y` has X as a superkey; 3NF still allows an exception when Y is a prime attribute.

`(student, subject, teacher)`, each teacher teaches one subject; candidate keys `(student, subject)` and `(student, teacher)`. There's `teacher → subject` but `teacher` isn't a superkey: 3NF holds (`subject` is prime), **BCNF doesn't**.

:::tradeoff[Stop at 3NF or decompose to BCNF]{level=senior}
Splitting into `teacher_subject(teacher PK, subject)` + `student_teacher(student, teacher)` removes the repetition, but "one teacher per subject per student" can no longer be enforced with a simple unique constraint. That's why people sometimes stop at 3NF.
:::

::::deep[The full BCNF example]
- Table `(student, subject, teacher)`: each teacher teaches only one subject, and each student takes each subject with one teacher.
- In the unsplit table, "teacher X teaches subject Y" repeats for every student.
- The difference from 3NF: BCNF applies to **every** functional dependency, dropping the prime-attribute exception.
::::

## 6. 4NF: multivalued dependencies

**Key idea:** don't put two **independent** sets of values for the same key into one table.

A **multivalued dependency** `A ↠ B`: each A maps to a **set** of B values, independent of the remaining columns.

| emp | skill | language |
| --- | --- | --- |
| Hai | Java | English |
| Hai | Java | Japanese |
| Hai | SQL | English |
| Hai | SQL | Japanese |

It's in BCNF (the PK is all three columns), but you must store the **Cartesian product** of skills × languages: one more skill means N more rows. The fix: `employee_skill(emp, skill)` and `employee_language(emp, language)`.

:::pitfall[Split for 4NF only when the two sets are truly independent]{level=mid}
If taking Piano implies the hobby Music, `(student, course, hobby)` must **not** be split. It's a violation only when `student ↠ course` and `student ↠ hobby` are **independent**.
:::

::::deep[The students, courses, hobbies 4NF example and a 4NF definition often stated loosely]
- Definition: a table is in **4NF** when it's in BCNF and has no non-trivial multivalued dependency whose left side isn't a superkey. Give each independent set its own table.
- You often hear "4NF = 3NF + no multivalued dependencies". Formally the prerequisite is **BCNF**.
- Multivalued dependencies are often explained in a muddled way. The essential point is **two mutually independent sets of values** attached to the same key.
- You store the full Cartesian product to avoid implying something false (that Hai only speaks Japanese while doing SQL).
- In practice you get 4NF "for free" if every many-to-many relationship has its own junction table. 4NF violations appear when someone merges two junction tables into one.
- **Split only when the two sets are truly independent; if a business rule links them, the three-column table is a legitimate fact.** This example is often introduced with "each course corresponds to one hobby", which gets it backwards. Before splitting, ask: "is there any business rule connecting these two columns?".
- The example (students, courses, hobbies) has the same shape as skills × languages. A student's courses and hobbies are independent, so it's split into two tables.
::::

## 7. 5NF: join dependencies

**Key idea:** split a three-column table into three two-column tables only under a **cyclic rule**.

**5NF** (Project-Join Normal Form): 4NF plus every **join dependency** is implied by the candidate keys.

The example rule: "**if** agent A represents company C, **and** A sells product type P, **and** C makes P, **then** A sells P for C".

| agent | company | product |
| --- | --- | --- |
| A1 | Sony | TV |
| A1 | Sony | Camera |
| A1 | Canon | Camera |

Under that rule, the three-column table is the join of `agent_company`, `agent_product` and `company_product`: split it and each fact is written once.

:::pitfall[Splitting for 5NF without a cyclic rule creates spurious rows]{level=senior}
If A1 sells only *specific* combinations, the table is already in 5NF; splitting and joining back produces fake rows (spurious tuples).
:::

::::deep[The subject, teacher, semester 5NF example: the often-missing cyclic rule]
5NF in plain words: suppose you split the table and join the pieces back into **exactly the original table (no rows lost, none added)**. If that split doesn't follow from the keys, the table isn't in 5NF yet. 5NF depends on **business rules**; you can't tell by looking at the data.

The agent example: keep three columns and every new company for A1 means inserting every combination by hand, which is error-prone. Without the cyclic rule, don't split.

The common example (subject, teacher, semester) splits the three-column table into three two-column tables but **never states the cyclic rule** that makes the split lossless. The rule you need: "if a teacher can teach subject X, **and** the teacher teaches in semester K, **and** X runs in semester K, **then** the teacher teaches X in semester K".

With that rule the split is correct; without it you keep the three-column table (see the pitfall just above). Under that assumption the key is all three columns. Try the question "next semester John doesn't know which subjects he'll teach yet, so how do we store that?". It shows that "John can teach X" and "John teaches in semester 3" are separate facts, so they go in separate two-column tables.
::::

## 8. Denormalization: when to break the rules

**Key idea:** normalization optimizes for writing correctly, at the cost of joins on read.

:::tradeoff[Normalize or denormalize]{level=senior}
| Technique | Example | The cost |
| --- | --- | --- |
| Stored counters/totals | `post.comment_count` | Needs an atomic `UPDATE ... SET c = c + 1` |
| Copying a column to avoid a join | `order.customer_name` | Drifts on rename; fine if it means "name at the time of ordering" |
| Materialized view, read model (CQRS), search index | Revenue per day, Elasticsearch | Stale data / eventual consistency |

1. **Normalize first (3NF/BCNF)**; denormalize only with numbers: which query is slow, by how much, at what load.
2. Every copy needs **one source of truth** and a sync mechanism (trigger, same transaction, events).
3. Write down why, in the migration or an ADR.
:::

::::deep[The booking.total_amount example and related posts]
- Real systems often deliberately **denormalize** in a few places, like the table above.
- Stored counters/totals must be kept in sync; concurrent writes go wrong easily without an atomic statement.
- `order.customer_name` copies a column to avoid a join; it can drift when the customer renames, which is fine if it means "name at the time of ordering".
- Materialized views / reporting tables (revenue per day): stale data, needs a refresh job.
- A separate read model (CQRS), search index (pushing to Elasticsearch): eventual consistency; needs syncing via outbox/CDC.
- Star schema for OLAP (fact + dimension tables) is not for OLTP.
- Writing down why stops the next person from "fixing it back to normal form" and killing performance.

A fully worked example: `booking.total_amount` in [Airline booking: a double-entry ledger and change history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su). The total can be computed from `booking_line` but is stored anyway, because it's the amount fixed at checkout. All three rules apply: the lines are the source of truth, the header is written in the same transaction with a CHECK, and a periodic reconciliation query must return zero rows.

[The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template) places normalization and denormalization inside the whole design process (access patterns, table templates, foreign keys, JSON, views). [Data modeling case studies](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich) applies them to six real problems.
::::

## Exercises

### Exercise 1: Five "which normal form is this table in?" quizzes

| Step | Check | Form |
| --- | --- | --- |
| (1) | Atomic cells, no repeating column groups | 1NF |
| (2) | No column depends on only part of a composite PK | 2NF |
| (3) | No `PK → X → Y` where X isn't a key | 3NF |

1. `Registration(RegistrationID PK, RegistrationDate, VolunteerID, LastName, FirstName, StreetAddress, City, State, Zip, Phone, Email)`. Volunteer 101 (same name, address, phone and email) appears in two registrations.
2. Like quiz 1, but with one combined "City, State, Zip Code" column (e.g. `Aurora, IL 60505`) and three columns `ActivityID1`, `ActivityID2`, `ActivityID3`.
3. `Invoice(InvoiceNumber PK, Date, PatronNumber)`.
4. `Booking(BookingID, ModelID, ModelLastName, ModelFirstName, ModelTypeID, TypeDescription, HourlyFee)` with composite PK `(BookingID, ModelID)`: one booking can hire several models.
5. `Booking(BookingID PK, Date, ClientID FK)` and `Client(ClientID PK, Name, Phone, Email)`.

::::deep[Solution to Exercise 1: the five quizzes]
**Quiz 1: 2NF, but not 3NF.** Every cell is atomic and the PK is one column, so partial dependencies are impossible. But `RegistrationID → VolunteerID → LastName, FirstName, StreetAddress, Phone, Email` is transitive: the volunteer's details are copied into every registration, exactly the repetition for volunteer 101. There's also `Zip → City, State`.

Fix: `Volunteer(VolunteerID PK, LastName, FirstName, StreetAddress, Zip, Phone, Email)` and `Registration(RegistrationID PK, RegistrationDate, VolunteerID FK)`. Splitting out `ZipCode(Zip, City, State)` is a judgement call: strict 3NF says split, but many systems keep City/State because real postal codes don't map cleanly one-to-one onto cities.

**Quiz 2: not even 1NF.** The "City, State, Zip Code" column holds a composite value (filtering by state means slicing strings). `ActivityID1..3` is a **repeating group**: a fourth activity needs a schema change, and "who signed up for activity X" needs an `OR` across three columns.

Fix: split `City`, `State` and `Zip` into three columns; move activities into `RegistrationActivity(RegistrationID, ActivityID, PRIMARY KEY (RegistrationID, ActivityID))`. Then apply the quiz 1 fix to reach 3NF.

**Quiz 3: 3NF (BCNF too).** Single-column PK, and `Date` and `PatronNumber` depend only on `InvoiceNumber`. `PatronNumber` is an FK to the patron table; storing only the number, not the name, means no transitive dependency.

**Quiz 4: 1NF, but not 2NF.** `ModelLastName`, `ModelFirstName` and `ModelTypeID` depend only on `ModelID`, part of the composite key. On top of that, `ModelID → ModelTypeID → TypeDescription, HourlyFee` is transitive, so fixing 2NF still wouldn't give 3NF. Fix it straight to 3NF:

- `ModelType(ModelTypeID PK, TypeDescription, HourlyFee)`
- `Model(ModelID PK, LastName, FirstName, ModelTypeID FK)`
- `BookingModel(BookingID, ModelID, PRIMARY KEY (BookingID, ModelID))`, plus `Booking(BookingID PK, ...)` for the booking's own details.

A business point: if the rate is locked in at booking time, store `agreed_hourly_fee` in `BookingModel`. That's a historical snapshot, not a violation (like `unit_price` in `order_item` in section 3).

**Quiz 5: both tables are in 3NF.** This is what "already split correctly" looks like: client details live in `Client`, the booking keeps only `ClientID`. The quiz checks whether you can recognise a design that's already fine, instead of always hunting for a violation.

**Summary:** 2NF, not 1NF, 3NF, 1NF, 3NF. The usual mistake is quiz 1: seeing repeated data and concluding "not 1NF". Repetition across rows is a symptom of a 2NF/3NF violation; 1NF is only about the values in each cell and repeating column groups.
::::

### Exercise 2 (extra practice): five tables of my own, covering BCNF and 4NF

- **(a)** `course(course_id PK, title, tags)` with `tags = 'java,spring,backend'`.
- **(b)** `enrollment(student_id, course_id, enrolled_at, course_title)`, PK `(student_id, course_id)`.
- **(c)** `order(order_id PK, customer_id, customer_email, total)`.
- **(d)** `class_room(student, subject, teacher)`: each teacher teaches one subject, PK `(student, subject)`.
- **(e)** `restaurant(restaurant, dish, delivery_area)`: dishes and delivery areas are independent, PK is all three columns.

::::deep[Solution to Exercise 2: five tables of my own]
- **(a)** Not even **1NF**: `tags` holds multiple values. Split into `course_tag(course_id, tag)`.
- **(b)** 1NF but **not 2NF**: `course_title` depends only on `course_id`, part of the key. Move it back to `course`.
- **(c)** 2NF (single-column PK) but **not 3NF**: `order_id → customer_id → customer_email` is transitive; the email belongs in `customer`. Exception: if it means "the email that receives *this order's* invoice", it's a legitimate attribute of the order.
- **(d)** **3NF** but **not BCNF**: `teacher → subject` while `teacher` isn't a superkey. Split into `teacher_subject(teacher, subject)` + `student_teacher(student, teacher)`.
- **(e)** BCNF but **not 4NF**: `restaurant ↠ dish` and `restaurant ↠ delivery_area` are two independent multivalued dependencies. Split into `restaurant_dish` and `restaurant_area`.
::::

## Remember

- [ ] Three anomalies: update, insert, delete.
- [ ] 1NF, 2NF, 3NF, BCNF in one sentence each; an example in 3NF but not BCNF.
- [ ] The purchase price is a historical snapshot, not duplication.
- [ ] Repetition across rows is a 2NF/3NF problem, not 1NF.
- [ ] Split for 4NF only for independent sets, for 5NF only under a cyclic rule.
- [ ] Denormalize: measure first, one source of truth, write down why.

## Useful phrases for interviews

- "Before normalizing, I'd list the functional dependencies, because every normal form is defined in terms of them."
- "This column depends on only part of the composite key, so it violates second normal form."
- "City depends on the key only through the zip code, which is a transitive dependency, so I'd move it to its own table."
- "I usually aim for third normal form or BCNF and denormalize only when I can point to a measured bottleneck."
- "That's not redundancy; it's a historical snapshot of the price at the time of purchase."
- "Every denormalized copy needs a single source of truth and a clear way to keep it in sync."
- "I'd split that table with an expand–contract migration: add the new table, dual-write, backfill in batches, switch reads, and only then drop the old column."
- "A decomposition has to be lossless: joining the pieces back must give exactly the original rows, no more and no fewer."
