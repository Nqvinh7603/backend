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

**BCNF** is stricter than 3NF: for **every** non-trivial functional dependency X → Y, X must be a **superkey**. 3NF still allows an exception when Y belongs to a candidate key. **4NF** removes **independent multi-valued dependencies** within one table; **5NF** removes join dependencies. In practice BCNF is enough for most OLTP, 4NF is worth knowing, 5NF is rare.

## 1. Which table is 3NF but not BCNF?

`booking(student, subject, tutor)` with two rules:

- Each tutor teaches one subject: `tutor → subject`.
- Each student takes each subject with one tutor: `(student, subject) → tutor`.

Candidate keys: `(student, subject)` and `(student, tutor)`. `tutor` isn't a superkey, but `subject` is a key attribute, so **3NF accepts it and BCNF doesn't**. Consequence: a tutor's subject is **repeated across rows**.

## 2. Does splitting lose anything?

```text
tutor_subject(tutor, subject)
student_tutor(student, tutor)
```

No more repetition, but the rule `(student, subject) → tutor` **can no longer be enforced with a simple unique constraint**. That's the classic trade-off: BCNF doesn't always preserve every dependency.

## 3. What does 4NF fix?

`employee_skill_language(emp, skill, language)` where skills and languages are **independent**:

- 3 skills × 2 languages = **6 rows of Cartesian product**.
- Adding one language means adding 3 rows.

Split into `emp_skill` and `emp_language`. This mistake is common when **two many-to-many relationships are merged into one table**.

## 4. When do you need 5NF?

A three-way table `(supplier, part, project)` should only be split into three two-way tables if there's a rule: "S supplies P, P is used in J, S serves J **implies** S supplies P to J". Without that rule the three-way table is correct.

## Summary

- BCNF: every FD's left side is a superkey.
- 3NF but not BCNF: a dependency on a key attribute causes repetition.
- A BCNF split may lose the ability to enforce one dependency.
- 4NF: separate independent multi-valued columns.
- 5NF: split a three-way table only when the business rule exists.

## Follow-up questions

- **Quick 4NF check?** Ask: are these two multi-valued columns related? If not, split.
- **Should you go deep into theory in interviews?** No; always bring it back to a real schema.
- **Trap:** "Higher normal forms are always better." Over-splitting complicates queries without removing real redundancy.
