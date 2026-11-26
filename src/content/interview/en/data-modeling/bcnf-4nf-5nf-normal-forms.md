---
title: "How does 3NF differ from BCNF, and do 4NF and 5NF matter in practice?"
level: mid
access: free
order: 70
tags: [normalization, schema-design]
posts: [database-phan-2]
related: [database-normalization-1nf-2nf-3nf, when-to-denormalize-sql-schema]
---

## Short answer

BCNF is stricter than 3NF: for *every* non-trivial functional dependency X → Y, X must be a superkey. 3NF still allows an exception when Y is part of a candidate key. 4NF removes independent multi-valued dependencies in one table; 5NF removes join dependencies. In practice BCNF is enough for most OLTP, 4NF is worth knowing, 5NF is rare.

## Deep dive

**3NF but not BCNF:** `booking(student, subject, tutor)` with rules "each tutor teaches one subject" (tutor → subject) and "each student studies each subject with one tutor" ((student, subject) → tutor). Candidate keys: (student, subject) and (student, tutor). `tutor → subject` has a non-superkey on the left, but `subject` is a key attribute, so 3NF accepts it and BCNF doesn't. Consequence: a tutor's subject repeats across rows. Split into `tutor_subject(tutor, subject)` and `student_tutor(student, tutor)` — at the cost that (student, subject) → tutor can no longer be enforced with a simple unique constraint. That is the classic trade-off: BCNF does not always preserve every dependency.

**4NF — multi-valued dependencies:** `employee_skill_language(emp, skill, language)` when skills and languages are independent. Three skills and two languages force six cartesian-product rows; adding a language means three new rows. Split into `emp_skill` and `emp_language`. This usually happens when two N–M relationships get merged into one table.

**5NF:** a three-way table `(supplier, part, project)` should be split into three pairwise tables only if a business rule says "if S supplies P, P is used in J and S serves J, then S supplies P to J". Without that rule the three-way table is correct.

## Tips & follow-ups

- Scoring line: "I check 4NF by asking whether these two multi-valued columns are related to each other."
- Senior angle: know that BCNF can lose the ability to enforce a dependency.
- Don't drown in theory; always bring it back to a real schema.
- **Common misconception:** "the higher the normal form the better" — over-splitting complicates queries without removing real redundancy.
