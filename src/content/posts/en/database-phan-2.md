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

This post tackles a harder question than writing queries: **how do you split data into tables correctly?** Get it wrong and the same fact lives in several places, you update one and forget the others, and some facts can't be stored at all until some unrelated fact exists. Normalization is the set of rules that prevents that. It helps to read [tables and primary keys](/en/posts/database) and [ERDs and foreign keys](/en/posts/database-erd-join-group-by) first. To practise right after this post, work through the [library system exercise](/en/posts/database-bai-tap-thu-vien).

Dialect: MySQL 8. Every query in this post was run on MySQL 8.4.

## 1. Why normalize: three kinds of anomaly

Take an "everything in one table" design for orders:

| order_id | customer_name | customer_phone | product_id | product_name | qty |
| --- | --- | --- | --- | --- | --- |
| 1 | Lan | 0901 | P1 | Keyboard | 1 |
| 1 | Lan | 0901 | P2 | Mouse | 2 |
| 2 | Lan | 0901 | P1 | Keyboard | 1 |

Three problems show up straight away:

- **Update anomaly:** Lan changes her phone number and you have to update 3 rows. Miss one and the data contradicts itself.
- **Insert anomaly:** you want to add a new product, "Monitor", that nobody has bought yet, but there's no `order_id` to put in the row.
- **Delete anomaly:** if Mouse only appears in order 1, deleting order 1 also deletes the fact that "product P2 is called Mouse". Likewise, deleting all of a customer's orders loses their phone number.

Normalization is the process of splitting tables so that **every fact is stored in exactly one place**, cutting redundancy and keeping updates safe.

### The foundation: functional dependencies

A **functional dependency** `A → B` means: if you know A, you can determine **exactly one** value of B. For example `product_id → product_name`, `zip_code → city`.

A few more terms:

- **Superkey:** a set of columns that uniquely identifies a row.
- **Candidate key:** a minimal superkey (remove any column and it stops being one). The PK is the candidate key you pick.
- **Prime attribute:** a column that's part of some candidate key.

Every normal form is a rule about *what is allowed to determine what*.

```mermaid
flowchart LR
  N1["1NF<br/>atomic values"] --> N2["2NF<br/>no partial<br/>dependency"] --> N3["3NF<br/>no transitive<br/>dependency"] --> BC["BCNF<br/>every determinant<br/>is a candidate key"] --> N4["4NF<br/>no independent<br/>multivalued deps"] --> N5["5NF<br/>no remaining<br/>join dependency"]
```

Each normal form includes the previous one. In practice, **3NF/BCNF** is enough for most OLTP systems. You'll rarely think about 4NF and 5NF, but senior interviews sometimes ask.

## 2. 1NF: one atomic value per cell

**Definition:** a table is in 1NF when every cell holds **a single, indivisible (atomic) value**, there are no repeating groups, and every row can be identified by a key.

A violation: a user with several phone numbers crammed into one cell:

| user_id | name | phones |
| --- | --- | --- |
| 1 | Minh | 0901111111, 0902222222 |

Or the "repeating group" version with `phone1`, `phone2`, `phone3`, which also breaks the spirit of 1NF: what about someone with four numbers? And finding "who has 0902..." means `OR`-ing three columns.

The fix: move it to a child table.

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
The senior take: "atomic" is relative to **how you query it**. An `address` string column is atomic if you only ever print it, but not if you need to filter by province. A `JSON` column or a PostgreSQL array technically breaks 1NF, but it's reasonable when the data is always read and written as a whole (say, UI settings). Don't use them when you need constraints, joins, or searches on individual elements.
:::

## 3. 2NF: no dependency on part of the key

**Definition:** a table is in 2NF when it's in 1NF and **every non-key column depends on the whole primary key**, not just part of it. 2NF only matters when the key has several columns (a composite key). A 1NF table with a single-column PK is automatically in 2NF.

My example: an order-lines table with PK `(order_id, product_id)`:

| order_id | product_id | qty | product_name | unit_price_now |
| --- | --- | --- | --- | --- |
| 10 | P1 | 1 | Keyboard | 1290000 |
| 11 | P1 | 3 | Keyboard | 1290000 |

- `qty` depends on **all** of `(order_id, product_id)`: fine for 2NF.
- `product_name` depends only on `product_id`, part of the key: **a 2NF violation**. The product name is repeated in every order.

The fix: a separate `product(product_id, product_name, unit_price)`; `order_item` keeps only `order_id, product_id, qty`.

The slides use the same idea: an employee table keyed by (employee number, department id), because employee numbers are only unique within a department. The employee's name depends on the whole key, but the department name depends only on the department id, so the department goes into its own table.

:::pitfall[The purchase price in `order_item` is not a 2NF violation]{level=mid}
The **price at the time of purchase** (`unit_price` in `order_item`) is *not* a 2NF violation. It's a different fact: "order 10 bought P1 at price X". It depends on the whole key, and you must keep it because product prices change. Telling "duplicated data" apart from "a historical snapshot" shows you understand the business.
:::

## 4. 3NF: no transitive dependencies

**Definition:** a table is in 3NF when it's in 2NF and **no non-key column depends transitively on the primary key**, i.e. there's no chain `PK → X → Y` where X isn't a key.

An example in the spirit of the slides: an employee table that stores a postcode, city and province:

| emp_id | name | zip | city | province |
| --- | --- | --- | --- | --- |
| 1 | Hai | 700000 | Thu Duc | HCMC |
| 2 | Nga | 700000 | Thu Duc | HCMC |

`emp_id → zip` and `zip → city, province`. So `city` and `province` depend on `emp_id` transitively, via `zip`. Renaming a city means updating every employee who lives there.

The fix: split out `zip_code(zip, city, province)`; keep `employee(emp_id, name, zip)`.

(On the slides, the title page of the 3NF section says "3NF (First normal form)" by mistake; it should be *Third* normal form.)

The classic mnemonic for 3NF: *every non-key column must describe "the key, the whole key, and nothing but the key"*. "The key" is 1NF, "the whole key" is 2NF, "nothing but the key" is 3NF.

## 5. BCNF: what the slides leave out

**Definition:** for **every** non-trivial functional dependency `X → Y`, X must be a superkey. 3NF has one exception (it allows `X → Y` if Y is a prime attribute); BCNF removes it.

Example: a table `(student, subject, teacher)` with the rules "each teacher teaches only one subject" and "each student takes each subject with one teacher". Candidate keys: `(student, subject)` and `(student, teacher)`. There's a dependency `teacher → subject`, but `teacher` isn't a superkey. So the table is in 3NF (because `subject` is a prime attribute) but **not BCNF**. The consequence: "teacher X teaches subject Y" is repeated for every student.

:::tradeoff[Stop at 3NF or decompose to BCNF]{level=senior}
A table `(student, subject, teacher)` with the rule "each teacher teaches only one subject" (`teacher → subject`) is in 3NF but not BCNF, so "teacher X teaches subject Y" is repeated for every student. Decomposing to BCNF: `teacher_subject(teacher PK, subject)` and `student_teacher(student, teacher)`. The price is that "one teacher per subject per student" can no longer be enforced with a simple unique constraint. That's why people sometimes stop at 3NF.
:::

## 6. 4NF: multivalued dependencies

A **multivalued dependency** `A ↠ B`: each value of A is associated with a **set** of B values, and that set is **independent** of the remaining columns. A table is in **4NF** when it's in BCNF and has no non-trivial multivalued dependency whose left side isn't a superkey.

(The slides say "4NF = 3NF + no multivalued dependencies". Formally the prerequisite is BCNF. The slides' explanation of multivalued dependencies is also a bit muddled; the essential point is **two mutually independent sets of values** attached to the same key.)

My example: an employee has several skills and speaks several languages, and the two have nothing to do with each other:

| emp | skill | language |
| --- | --- | --- |
| Hai | Java | English |
| Hai | Java | Japanese |
| Hai | SQL | English |
| Hai | SQL | Japanese |

The PK is all three columns, so it's in BCNF. But to avoid implying something false (that Hai only speaks Japanese while doing SQL), you're forced to store the **Cartesian product** of skills × languages. Adding one skill adds N rows. `emp ↠ skill` and `emp ↠ language` are two independent multivalued dependencies.

The fix: `employee_skill(emp, skill)` and `employee_language(emp, language)`.

The slides' example has exactly the same shape: students, courses and hobbies, where a student's courses and hobbies are independent, so it's split into two tables.

:::pitfall[The 4NF example only works if the two sets are independent; "each course goes with one hobby" gets it backwards]{level=mid}
The 4NF slide leads in with "each course corresponds to one hobby" and then asks "what if a student has several hobbies?". That lead-in contradicts the idea of a multivalued dependency: if courses and hobbies really were linked (taking Piano means your hobby is Music), then `(student, course, hobby)` would be a legitimate three-way fact and must **not** be split. The table only violates 4NF when `student ↠ course` and `student ↠ hobby` are **independent**: a student's set of courses says nothing about their set of hobbies, so the table is forced to store the Cartesian product. Before splitting, ask: "is there any business rule connecting these two columns?".
:::

In practice you usually get 4NF "for free" if you model each many-to-many relationship with its own junction table. 4NF violations tend to appear when someone tries to merge two junction tables into one.

## 7. 5NF: join dependencies

**Definition:** a table is in **5NF** (Project-Join Normal Form) when it's in 4NF and every **join dependency** is implied by the candidate keys. In plain words: if you can split the table into smaller tables and join them back to get **exactly the original table (no rows lost, none added)**, and that split doesn't follow from the keys, the table isn't in 5NF yet. Conversely, a table is in 5NF when it can't be split further without losing information.

My example: agents selling products for companies, with the business rule "**if** agent A represents company C, **and** A sells product type P, **and** C makes P, **then** A sells P for C".

| agent | company | product |
| --- | --- | --- |
| A1 | Sony | TV |
| A1 | Sony | Camera |
| A1 | Canon | Camera |

Given that rule, the three-column table is just the join of three two-column tables: `agent_company`, `agent_product`, `company_product`. Stored as three columns, every time A1 picks up a new company you have to work out and insert every combination by hand, which is error-prone. Stored as three tables, each fact is written exactly once.

:::pitfall[Splitting a three-column table for 5NF without the cyclic rule creates spurious rows]{level=senior}
A table `(agent, company, product)` can be split into three two-column tables `agent_company`, `agent_product`, `company_product` only under the cyclic rule "if A represents C, A sells P and C makes P, then A sells P for C". Without that rule (A1 sells only *specific* combinations), splitting into three tables and joining back produces fake rows (spurious tuples). In that case the three-column table is already in 5NF and **must not** be split. 5NF depends on **business rules**; you can't tell by looking at the data.
:::

The slides' example (subject, teacher and semester) splits the three-column table into three two-column tables but **never states the cyclic rule** that makes the split lossless. The rule you need is: "if a teacher can teach subject X, **and** the teacher teaches in semester K, **and** subject X runs in semester K, **then** the teacher teaches X in semester K". With that rule the split is correct; without it you must keep the three-column table (see the pitfall just above). Under that assumption, the example illustrates this: the key is all three columns, and the question "next semester John doesn't know which subjects he'll teach yet, so how do we store that?" shows that "John can teach subject X" and "John teaches in semester 3" are separate facts, so they belong in separate two-column tables.

## 8. Denormalization: when to break the rules

:::tradeoff[Normalize or denormalize]{level=senior}
Normalization optimizes for **writing correctly**. Reads may need many joins. Real systems often deliberately **denormalize** in a few places:

| Technique | Example | The cost |
| --- | --- | --- |
| Stored counters/totals | `post.comment_count` | Must be kept in sync; concurrent writes go wrong easily (use an atomic `UPDATE ... SET c = c + 1`) |
| Copying a column to avoid a join | `order.customer_name` | Can drift when the customer renames. Fine if it means "name at the time of ordering" |
| Materialized views / reporting tables | Revenue per day | Stale data; needs a refresh job |
| A separate read model (CQRS), search index | Pushing to Elasticsearch | Eventual consistency; needs syncing via outbox/CDC |
| Star schema for OLAP | Fact + dimension tables | Not for OLTP |

My rules of thumb:

1. **Design normalized first (3NF/BCNF)** and only denormalize with concrete numbers: which query is slow, by how much, at what load.
2. Every copy needs **one source of truth** and an explicit sync mechanism (trigger, same transaction, events).
3. Write down why, in the migration or an ADR, so the next person doesn't "fix it back to normal form" and kill performance.
:::

A fully worked example of deliberate denormalisation: `booking.total_amount` in [Airline booking: a double-entry ledger and change history](/en/posts/dat-ve-may-bay-booking-ledger-lich-su). The total can be computed from the `booking_line` rows but is stored anyway, because it is the amount fixed at checkout and sent to the payment gateway. That post applies all three rules above: the lines are the source of truth, the header is written in the same transaction and has a CHECK, and a periodic reconciliation query must return zero rows.

Normalization and denormalization are placed inside the whole design process (access patterns, table templates, foreign keys, JSON, views) in [The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template), and applied to six real problems in [Data modeling case studies](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich).

## Exercises

### Exercise 1: The slides' five "which normal form is this table in?" quizzes

The last slides of the normalization lesson are five quizzes, each showing a table (as an image) and asking which normal form it's in. I describe each table's structure in words, then solve it. The general recipe: (1) are all cells atomic, and are there repeating column groups → 1NF; (2) is the PK composite, and does any column depend on only part of it → 2NF; (3) is there a chain `PK → X → Y` where X isn't a key → 3NF.

**Quiz 1.** A volunteer registration table `Registration(RegistrationID PK, RegistrationDate, VolunteerID, LastName, FirstName, StreetAddress, City, State, Zip, Phone, Email)`. In the sample data, volunteer 101 (same name, address, phone and email) appears in two different registrations.

<details><summary>Answer</summary>

**2NF, but not 3NF.** Every cell is atomic and the PK is a single column, so partial dependencies are impossible (2NF holds). But `RegistrationID → VolunteerID → LastName, FirstName, StreetAddress, Phone, Email` is a transitive dependency: the volunteer's details are copied into every registration they make, exactly the repetition you see for volunteer 101. There's a second chain too: `Zip → City, State`.

Fix: `Volunteer(VolunteerID PK, LastName, FirstName, StreetAddress, Zip, Phone, Email)` and `Registration(RegistrationID PK, RegistrationDate, VolunteerID FK)`. Whether to go further and split out `ZipCode(Zip, City, State)` is a judgement call: strict 3NF says split, but many systems keep City/State in the address because real-world postal codes don't map cleanly one-to-one onto cities.
</details>

**Quiz 2.** The same registration idea, but the address has a single combined "City, State, Zip Code" column (e.g. `Aurora, IL 60505`), plus three columns `ActivityID1`, `ActivityID2`, `ActivityID3` for the activities the person signed up for.

<details><summary>Answer</summary>

**Not even 1NF.** Two problems: the "City, State, Zip Code" column holds a composite, non-atomic value (filtering by state means slicing strings), and `ActivityID1..3` is a **repeating group**: signing up for a fourth activity needs a schema change, and "who signed up for activity X" needs an `OR` across three columns.

Fix: split `City`, `State` and `Zip` into three columns, and move activities into a child table `RegistrationActivity(RegistrationID, ActivityID, PRIMARY KEY (RegistrationID, ActivityID))`. Then apply the quiz 1 fix to reach 3NF.
</details>

**Quiz 3.** `Invoice(InvoiceNumber PK, Date, PatronNumber)`.

<details><summary>Answer</summary>

**3NF** (BCNF too). Single-column PK, and every non-key column (`Date`, `PatronNumber`) depends only on `InvoiceNumber`; none depends on another non-key column. `PatronNumber` is an FK to the patron table; the invoice stores only the number, not the patron's name, so there's no transitive dependency.
</details>

**Quiz 4.** `Booking(BookingID, ModelID, ModelLastName, ModelFirstName, ModelTypeID, TypeDescription, HourlyFee)` with composite PK `(BookingID, ModelID)`: one booking can hire several models.

<details><summary>Answer</summary>

**1NF, but not 2NF.** `ModelLastName`, `ModelFirstName` and `ModelTypeID` depend only on `ModelID`, part of the composite key (a partial dependency). On top of that, `ModelID → ModelTypeID → TypeDescription, HourlyFee` is transitive, so even after fixing 2NF it still wouldn't be 3NF.

Fix it straight to 3NF:

- `ModelType(ModelTypeID PK, TypeDescription, HourlyFee)`
- `Model(ModelID PK, LastName, FirstName, ModelTypeID FK)`
- `BookingModel(BookingID, ModelID, PRIMARY KEY (BookingID, ModelID))`, plus a `Booking(BookingID PK, ...)` table for the booking's own details.

A business point: if the rate is locked in at booking time, store `agreed_hourly_fee` in `BookingModel`. That's a historical snapshot, not a normalization violation (like `unit_price` in `order_item` in section 3).
</details>

**Quiz 5.** Two tables: `Booking(BookingID PK, Date, ClientID FK)` and `Client(ClientID PK, Name, Phone, Email)`.

<details><summary>Answer</summary>

Both tables are in **3NF**. This is what "already split correctly" looks like: client details live in `Client`, and the booking keeps only `ClientID`. The quiz deliberately shows a two-table design to check whether you can recognise a design that's already fine, instead of always hunting for a violation.
</details>

The five answers: 2NF, not 1NF, 3NF, 1NF, 3NF. The usual mistake is quiz 1: seeing repeated data and concluding "not 1NF", when repetition across rows is a symptom of a 2NF/3NF violation; 1NF is only about the values inside each cell and repeating column groups.

### Exercise 2 (extra practice): five tables of my own, covering BCNF and 4NF

The slides' quizzes stop at 3NF. I wrote the five tables below to practise the higher normal forms too.

**(a)** `course(course_id PK, title, tags)` with `tags = 'java,spring,backend'`.

<details><summary>Answer</summary>

Not even **1NF**: `tags` holds multiple values. Split into `course_tag(course_id, tag)`.
</details>

**(b)** `enrollment(student_id, course_id, enrolled_at, course_title)`, PK `(student_id, course_id)`.

<details><summary>Answer</summary>

1NF but **not 2NF**: `course_title` depends only on `course_id`, part of the key. Move `course_title` back to `course`.
</details>

**(c)** `order(order_id PK, customer_id, customer_email, total)`.

<details><summary>Answer</summary>

2NF (single-column PK) but **not 3NF**: `order_id → customer_id → customer_email` is transitive. The email belongs in `customer`. Exception: if it means "the email that receives *this order's* invoice", it's a legitimate attribute of the order.
</details>

**(d)** `class_room(student, subject, teacher)` where each teacher teaches one subject, PK `(student, subject)`.

<details><summary>Answer</summary>

**3NF** but **not BCNF**: `teacher → subject` while `teacher` isn't a superkey. Split into `teacher_subject(teacher, subject)` + `student_teacher(student, teacher)`.
</details>

**(e)** `restaurant(restaurant, dish, delivery_area)`, where a restaurant's dishes and delivery areas are independent; PK is all three columns.

<details><summary>Answer</summary>

BCNF but **not 4NF**: `restaurant ↠ dish` and `restaurant ↠ delivery_area` are two independent multivalued dependencies. Split into `restaurant_dish` and `restaurant_area`.
</details>

## Interview questions

### Junior

:::interview[What is normalization and why do we do it?]{level=junior}
It's organizing tables so that each fact is stored once, based on functional dependencies. The goal is to reduce redundancy and avoid update/insert/delete anomalies, so the data can't contradict itself when it changes.
:::

:::interview[State 1NF, 2NF and 3NF in one sentence each.]{level=junior}
1NF: one atomic value per cell, no repeating groups. 2NF: 1NF plus every non-key column depends on the *whole* key, not part of it. 3NF: 2NF plus no non-key column depends on the key transitively through another non-key column.
:::

:::interview[Can a table with a single-column PK violate 2NF?]{level=junior}
No. A partial dependency needs a key of two or more columns. A 1NF table with a single-column PK is automatically in 2NF, though it can still violate 3NF.
:::

:::interview[What's wrong with storing tags as "a,b,c" in one column?]{level=junior}
It breaks 1NF. You can't put an FK or uniqueness on individual tags, searching by tag needs `LIKE '%b%'` (no index, and it also matches "bb"), and adding or removing a tag means parsing strings. Use an `item_tag(item_id, tag)` table.
:::

:::interview[A table has columns `phone1`, `phone2`, `phone3` (or `ActivityID1..3`). Which normal form does it break? What about data repeated across rows?]{level=junior}
Numbered columns are a **repeating group**, which breaks 1NF: a fourth item needs a schema change, and searching by value needs an `OR` across columns. Fix it with a child table `(owner_id, value)`. Data repeated across rows (the same person's name and address in several rows) isn't a 1NF problem; it's the symptom of a partial (2NF) or transitive (3NF) dependency: the data depends on some other column rather than the key, so it belongs in its own table.
:::

### Mid

:::interview[How does 3NF differ from BCNF? Give an example.]{level=mid}
BCNF requires every determinant (left side of a functional dependency) to be a superkey. 3NF makes an exception when the right side is a prime attribute. Example: `(student, subject, teacher)` with `teacher → subject` is in 3NF because `subject` belongs to the key `(student, subject)`, but not in BCNF because `teacher` isn't a superkey.
:::

:::interview[What is a multivalued dependency, and when is 4NF violated?]{level=mid}
`A ↠ B` holds when each A maps to a set of B values that's independent of the other columns. 4NF is violated when one table holds two independent sets for the same key (employee × skill × language), forcing you to store the Cartesian product. The fix is one table per set.
:::

:::interview[Is storing `unit_price` in `order_item` denormalization?]{level=mid}
No, if it means "the price at purchase time". That's a historical fact that depends on the order line, different from the current price in `product`. If you don't store it, changing a product's price corrupts every old invoice.
:::

:::interview[Does normalization make a system slower?]{level=mid}
The write path is usually faster (one place to update, narrower rows, fewer indexes per table). The read path may need extra joins, but joins on indexed keys are cheap in OLTP. Real slowness shows up only in big aggregates or very hot read paths, and that's when you denormalize selectively, based on measurements rather than guesses.
:::

### Senior

:::interview[When do you deliberately denormalize, and how do you keep the data correct?]{level=senior}
When measurements show joins or aggregates are the bottleneck on a hot read path (e.g. counting comments every time a feed loads). The copy needs one source of truth and an explicit sync mechanism: update it in the same transaction with an atomic increment (`SET c = c + 1`), or asynchronously via outbox/CDC if eventual consistency is acceptable. Add a periodic reconciliation job to fix drift, and document the decision.
:::

:::interview[Does 5NF matter in practice?]{level=senior}
Rarely. It only comes up with cyclic business rules (if A–B, B–C and C–A all hold, then A–B–C holds). The practical lesson: splitting a three-way table into three two-way tables is only correct if that rule really exists; otherwise joining back produces spurious rows. The decision must come from the business rules, not from sample data.
:::

:::interview[How does a normalized OLTP schema differ from a reporting/OLAP schema?]{level=senior}
OLTP: many small writes that must be correct, so normalize to 3NF/BCNF and index for point queries. OLAP: big scans, few writes, so use a star/snowflake schema (fact table plus denormalized dimensions), usually in a columnar store in a separate warehouse fed by ETL/CDC. Mixing both workloads on one database lets heavy reports steal locks and I/O from transactions.
:::

:::interview[A 50-million-row production table violates 3NF. How do you split it without downtime?]{level=senior}
Use **expand–contract** (parallel change) over several deploys: (1) create the new table, which nothing reads yet; (2) make the code write to both the old column and the new table; (3) backfill old data in small batches (a few thousand rows each, with pauses) so you don't hold long locks or make replicas lag; (4) reconcile the two sources; (5) switch reads to the new table behind a feature flag so you can switch back; (6) stop writing the old column, and only then `DROP` it. Every step can be rolled back. For big `ALTER TABLE`s on MySQL, use online DDL (`ALGORITHM=INPLACE/INSTANT`) or a tool like gh-ost or pt-online-schema-change.
:::

## Useful phrases for interviews

- "Before normalizing, I'd list the functional dependencies, because every normal form is defined in terms of them."
- "This column depends on only part of the composite key, so it violates second normal form."
- "City depends on the key only through the zip code, which is a transitive dependency, so I'd move it to its own table."
- "I usually aim for third normal form or BCNF and denormalize only when I can point to a measured bottleneck."
- "That's not redundancy; it's a historical snapshot of the price at the time of purchase."
- "Every denormalized copy needs a single source of truth and a clear way to keep it in sync."
- "I'd split that table with an expand–contract migration: add the new table, dual-write, backfill in batches, switch reads, and only then drop the old column."
- "A decomposition has to be lossless: joining the pieces back must give exactly the original rows, no more and no fewer."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
