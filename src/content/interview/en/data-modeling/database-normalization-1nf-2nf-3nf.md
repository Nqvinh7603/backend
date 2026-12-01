---
title: "What is normalization? State 1NF, 2NF and 3NF briefly?"
level: junior
access: free
order: 110
subtopic: schema-basics
tags: [normalization, schema-design]
posts: [database-phan-2, bai-tap-sql-e-learning]
related: [when-to-denormalize-sql-schema, foreign-keys-and-relationship-tables]
quiz:
  question: "Table `order_items(order_id, product_id, product_name, qty)` with key `(order_id, product_id)`. `product_name` repeats across rows. Which normal form is violated?"
  options:
    - "2NF: `product_name` depends only on `product_id`, part of the composite key"
    - "1NF: data repeated across rows is a repeating group"
    - "3NF: `product_name` depends transitively through `qty`"
    - "None, because every cell holds a single atomic value"
  answer: 0
  why: "A column depending on part of a composite key violates 2NF. Data repeated across rows is not a 1NF violation; 1NF only says each cell holds one atomic value."
---

## Short answer

**Normalization** organizes tables so **each fact is stored once**, avoiding insert, update and delete anomalies.

```mermaid
flowchart TD
  A["Raw table"] -->|"atomic cells,<br/>no repeating groups"| N1["1NF"]
  N1 -->|"depends on whole key"| N2["2NF"]
  N2 -->|"remove transitive deps"| N3["3NF"]
```

**3 points to say:**

1. **1NF**: each cell holds one **atomic value**, no repeating groups.
2. **2NF**: non-key columns depend on the **whole composite key**; **3NF**: no **transitive** dependency through another non-key column.
3. Data repeated across rows is usually a **2NF/3NF** violation, not 1NF.

## 1. What's the line to remember?

Every column depends on **"the key, the whole key, and nothing but the key"**:

| Form | Phrase | Meaning |
|---|---|---|
| 1NF | the key | There's a key, one value per cell |
| 2NF | the whole key | Depends on the entire composite key, not part of it |
| 3NF | nothing but the key | No dependency via another column |

## 2. What does a 1NF violation look like?

A column `tags = 'java,sql,kafka'` or a column group `phone1, phone2, phone3`.

- You can't index each tag; `LIKE '%sql%'` wrongly matches `mysql`.
- No FKs; a fourth phone number needs `ALTER TABLE`.

Fix: a child table `user_phone(user_id, phone)` or a join table `post_tag`.

## 3. What about 2NF and 3NF violations?

- **2NF** can only fail with a **composite key**. `enrollment(student_id, course_id, course_name, grade)`: `course_name` depends only on `course_id`, so move it to `course`.
- **3NF**: `employee(id, dept_id, dept_name)`: `dept_name` depends on `dept_id`. Renaming a department means editing thousands of rows; miss one and the **data contradicts itself** (an update anomaly).

A table with a single-column PK can't violate 2NF, but can still violate 3NF.

## 4. Where does an attribute belong?

**A student's rating of a course** belongs to the `user_course` relationship, since it depends on the (user, course) pair. `course` should only hold an aggregate (average rating) if you need it cached.

## Follow-up questions

- **Does normalization slow things down?** More joins on reads, but lean, consistent writes; denormalize deliberately when you can measure it. OLTP usually stops at 3NF/BCNF.
- **How do you answer well?** Always give a concrete anomaly, not just the definition.
- **How does BCNF differ from 3NF?** BCNF requires the left side of every functional dependency to be a superkey; 3NF still allows an exception when the right side is a key attribute.
- **Trap:** "PostgreSQL has arrays, so a list in one column is fine." Technically allowed, but you lose FKs and need GIN; only suits simple tags.

::::deep[BCNF, 4NF and 5NF by example]
- **3NF but not BCNF**: `booking(student, subject, tutor)` with `tutor → subject` and `(student, subject) → tutor`. `tutor` is not a superkey, so a tutor's subject repeats across rows. Splitting into `tutor_subject(tutor, subject)` and `student_tutor(student, tutor)` removes the repetition, but `(student, subject) → tutor` can no longer be enforced with a simple unique constraint: BCNF cannot always preserve every dependency.
- **4NF**: `employee_skill_language(emp, skill, language)` where skills and languages are independent: 3 skills × 2 languages = 6 Cartesian rows. Split into `emp_skill` and `emp_language`. It shows up when two N–M relations get merged into one table; quick check: "are these two multi-valued columns related at all?".
- **5NF**: a three-way table `(supplier, part, project)` should only be split into three two-way tables if the rule "S supplies P, P is used in J, S serves J, therefore S supplies P to J" holds. Without that rule the three-way table is correct.

Interviews rarely go deep into this theory; always bring it back to a real schema, and remember a higher normal form is not automatically better.
::::
