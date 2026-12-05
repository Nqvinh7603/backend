---
title: "Code review when AI writes most of the code: goals, small PRs and labelled comments"
description: "What review is for when PRs arrive faster than people can read them: splitting the work between CI, AI and human reviewers, PR size (and a figure that's often misattributed), a Java/Spring checklist, peer and group review, labelled TODO/NIT/OPTIONAL/FYI comments."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [code-review, pull-request, review-comments, static-analysis, archunit]
---

> **Code review** series: **1. Goals, process and writing comments** · [2. Resolving disagreements and worked reviews](/en/posts/code-review-bat-dong-va-review-mau)

:::summary
```mermaid
flowchart LR
  P["PR"] --> M["CI: format, lint,<br/>ArchUnit, tests, secrets"]
  M --> A["AI: first pass"]
  A --> H["Human: design,<br/>behavior, risk"]
  H --> G["Merge"]
```

- Review has two goals: keep quality up and let people on the team learn from each other; it doesn't replace tests.
- AI raises the number of PRs but not human reading capacity; machines and AI handle the repetitive part, people the judgment.
- Only small PRs get really read. Google: ~100 lines is reasonable, 1,000 is too big; 400 lines is SmartBear's number at Cisco.
- Read the description → tests → design files → details, and open the places that should have changed too.
- Every comment has a label: `TODO` blocks the merge; `NIT`, `OPTIONAL`, `FYI` don't.

**Read on if:** your team's PRs wait more than a day for review, or you've approved a 1,500-line PR in two minutes.
:::

::::sheet
### What review is for
Two goals: **quality control** (product and codebase) and **growing people**. As a side effect knowledge spreads and the **bus factor** (how many people can leave before the project stalls) goes up.

- Product: bugs, security holes, behaviour that misses requirements
- Codebase: design, maintainability, consistency
- People: reviewer and author learn from each other
- Not a test replacement, not a place for personal taste

### The life of a PR
The author carries most of the load: **self-review**, write the description, assign reviewers only when CI is green. Big changes get a group review.

```mermaid
flowchart TD
  A["Self-review, write description"] --> C{"CI green?"}
  C -- no --> A
  C -- yes --> D{"Big change?"}
  D -- no --> E["Peer review"]
  D -- yes --> F["Group review"]
  E --> G{"Blocking comments left?"}
  F --> G
  G -- yes --> A
  G -- no --> J["Approve, merge"]
```

### Read a PR in order
Read **description → tests → design files** (interfaces, entities, migrations) → details. Don't read only the diff: bugs hide where something should have changed too.

- Changed a return value without checking callers
- Added an enum value without checking the `switch`es
- Added a column without a migration
- Backend: also concurrency, timeouts, security, N+1

### Small PRs get real reviews
Google: about **100 lines** is reasonable, 1,000 is too large. The ~400-line figure comes from SmartBear's study at Cisco, not Google.

| How to split | Example |
| --- | --- |
| Refactor apart from behaviour | Rename the package in its own PR |
| Expand/contract migration | Add column, backfill, then drop old one |
| Feature flag | Merge parts while still switched off |

### Labelled comments
Comment on the **code**, not the person; explain why and offer an alternative. **Labels** tell the author what blocks the merge.

| Label | Meaning | Blocks merge? |
| --- | --- | --- |
| `TODO` | Real bug, must fix | Yes |
| `NIT` | Small detail | No |
| `OPTIONAL` | Suggestion, author decides | No |
| `FYI` | Just so you know | No |

### Remember
- What a machine can check goes in CI: format, lint, ArchUnit, secrets.
- First response within one working day at most.
- Praise specifically so the author knows what to keep.
- Block on fast, reliable checks; fix flaky checks at once.
### Interview points
- How many lines is right? → The smaller the better, ~100 per Google.
- 30 comments about formatting? → Put a formatter in CI; taste becomes NIT.
- Review becoming a bottleneck? → Small PRs, measured response time, CODEOWNERS.
### Common mistakes
- Unlabelled comments: every matter of taste becomes a merge condition.
- Reading only the diff, missing callers and `switch`es that should change.
- A hard 90% coverage threshold: breeds empty tests to hit the number.
::::

## 1. The problem

A five-person team turns on coding agents: weekly PRs go from 20 to 55, averaging 900 lines, with 2 days to first review. A 1,500-line PR gets approved after two minutes; a 40-line PR gets 30 comments about naming.

## 2. Key idea

A reviewer's reading capacity is fixed; the amount of code isn't. Review breaks when people read what machines could, or read too much at once. Finding every bug is the job of tests and CI.

| Failure mode | Sign | Fix |
| --- | --- | --- |
| Rubber stamp | 1,500-line PR approved in 2 minutes | split PRs, set a response-time target |
| Battlefield | 30 comments about naming | move rules to CI, taste is a `NIT` |
| Bottleneck | 2-day waits, one senior reviews everything | `CODEOWNERS`, measure time to first review |

### 2.1 Which layer checks what?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Peer review before merge | the default; anything touching money, security, schema | docs, small config with fast rollback |
| AI first pass | diff summaries, common bugs, missing tests | replacing a human signature in high-risk areas |
| Blocking CI checks | fast, reliable checks: build, tests, format, secrets | slow, flaky checks, or ones needing judgment |

**Comment labels**: `TODO` (bug or risk, blocks merge), `NIT` (small detail), `OPTIONAL` (suggestion), `FYI` (for information), plus `QUESTION` and `PRAISE`. Every `TODO` states the consequence and a fix.

## 3. In Java

Rules reviewers keep repeating become ArchUnit tests, so nobody has to repeat them:

```java
@AnalyzeClasses(packages = "com.example.booking")
class ArchitectureTest {
    @ArchTest
    static final ArchRule servicesUseFinalFields = fields()
            .that().areDeclaredInClassesThat().areAnnotatedWith(Service.class)
            .and().areNotStatic()
            .should().beFinal()
            .because("@RequiredArgsConstructor only injects final fields");

    @ArchTest
    static final ArchRule controllersDoNotTouchRepositories = noClasses()
            .that().areAnnotatedWith(RestController.class)
            .should().dependOnClassesThat().areAssignableTo(Repository.class);
}
```

Other languages: dependency-cruiser for TypeScript, import-linter for Python.

::::deep[How to split a big PR]
- **Separate refactors from features**: a package-rename PR has only imports, and reviewers check "CI green, diff is only imports".
- **Stacked PRs**: a chain of PRs, each under ~300 meaningful changed lines.
- **Feature flags**: merge new code switched off, turn it on later.
- **Expand/contract** for migrations: add the table or column first; nobody uses it yet, so it deploys safely.
- Reading order for a PR: description, tests, design files, then details; also open callers, `switch`es and DTOs that should have changed.
::::

## 4. Working with AI

**Hand to AI:** summarizing the diff by risk area, drafting the PR description, proposing how to split a big PR, suggesting missing tests.

**Check yourself when an AI joins the review:**

- [ ] Bot comments carry labels too; no bot comment blocks a merge without a human confirming it.
- [ ] An AI-drafted PR description matches the diff: every file it mentions is in the diff and vice versa.
- [ ] "No behavior change" comes with evidence: characterization tests written first, not just "tests still green".
- [ ] PRs over ~400 meaningful changed lines were asked to split, even when an agent wrote them.

## 5. Exercises

### Exercise 1: Review an AI-written endpoint

An agent opens a PR "Add an API to search orders by status, tested manually". Write labelled comments, each `TODO` with a consequence and a fix.

```java
private static final SimpleDateFormat FMT = new SimpleDateFormat("yyyy-MM-dd");

@GetMapping("/orders")
public List<OrderDto> search(@RequestParam String status, @RequestParam String from) {
    try {
        String sql = "SELECT * FROM orders WHERE status = '" + status + "' AND created_at >= '" + from + "'";
        List<Order> orders = jdbc.query(sql, new BeanPropertyRowMapper<>(Order.class));
        List<OrderDto> result = new ArrayList<>();
        for (Order o : orders)
            result.add(new OrderDto(o.getId(), FMT.format(o.getCreatedAt()), items.findByOrderId(o.getId())));
        return result;
    } catch (Exception e) {
        return List.of();
    }
}
```

::::deep[Solution 1]
1. **TODO**: concatenating into SQL is SQL injection (`status=' OR '1'='1`). Use `?` parameters, and parse `from` into a `LocalDate` so bad input gets a 400.
2. **TODO**: `catch (Exception e) { return List.of(); }` turns every failure (DB down, bugs) into "no orders". Drop the catch and let the global handler return 500 and log.
3. **TODO**: a shared `static` `SimpleDateFormat` isn't thread-safe: wrong dates under load. Use `DateTimeFormatter`.
4. **TODO**: `findByOrderId` in a loop is N+1: 500 orders means 501 queries. Fetch items with one `WHERE order_id IN (...)`.
5. **TODO**: no pagination, `SELECT *`: a common status returns hundreds of thousands of rows.
6. **QUESTION**: is there a list of valid `status` values? If so, use an enum.

"Tested manually" with a few real statuses exposes none of these: review reads failure and load behavior, not just the happy path.
::::

### Exercise 2: Read the team's review metrics

After three months with agents: median time to first review 31 hours; median PR 870 lines; 58% of PRs over 500 lines approved in under 5 minutes; 40% of comments about formatting and naming; one senior reviews 70% of PRs. Diagnose it and name three things to do this week.

::::deep[Solution 2]
All three failure modes from section 2.

1. Turn on blocking formatter and linter checks in CI, and treat taste as `NIT`: most of that 40% disappears.
2. `CODEOWNERS` by directory; the senior is required only in high-risk areas.
3. A size convention (warn above 400 meaningful changed lines) for people and agents alike, written into `AGENTS.md`; target first review within one working day.

A 5-minute approval of a 500-line PR is a signal, not a crime: ask the reviewer what they relied on.
::::

## Summary

- Review protects quality and helps people learn; it doesn't replace tests.
- CI for hard rules, AI for the first pass, humans for design, behavior and risk.
- Only small PRs get really read; split with separate refactors, stacked PRs, feature flags.
- Every comment has a label; only `TODO` blocks, with a consequence and a fix.
- A rule repeated twice becomes a machine check.

Further reading: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

## Useful phrases for interviews

- "I review the description and the tests first, so I know what the change is supposed to do before I read the code."
- "Every comment gets a label, so the author knows which ones block the merge."
- "This is a TODO because the first request will hit a NullPointerException; here's a suggested fix."
- "Anything a machine can check, we check in CI, so humans can focus on design and behaviour."
- "Smaller PRs get better reviews, so we split refactoring from behaviour changes."
- "We aim for a first response within a few hours, and at most one business day."
- "Google's guide says about a hundred lines is reasonable; the four-hundred-line figure comes from the SmartBear study."
- "Reading only the diff misses the call sites that should have changed too."
- "The AI reviewer does the first pass; a person still signs off on money, permissions and migrations."
