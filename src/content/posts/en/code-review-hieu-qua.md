---
title: "Code review when AI writes most of the code: goals, small PRs and labelled comments"
description: "What review is for when PRs arrive faster than people can read them: splitting the work between CI, AI and human reviewers, PR size (and a figure that's often misattributed), a Java/Spring checklist, peer and group review, labelled TODO/NIT/OPTIONAL/FYI comments."
date: 2026-11-18
area: work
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
### Goals of code review
Code review keeps quality up and helps people on the team learn from each other. As more people know the code, the **bus factor** (how many people can leave before the project stalls) goes up.

- Find bugs, security holes and behaviour that misses requirements
- Keep the design consistent and maintainable
- Reviewer and author learn from each other
- Review doesn't replace tests or enforce personal taste

### The pull request review process
The author self-reviews, writes the description and assigns reviewers only when CI is green. Big changes get a group review.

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

### What order to read a pull request in
Read the description first, then the tests, the design files (interfaces, entities, migrations) and finally the details. Open code outside the diff too, because bugs are often in places that should have changed.

- If a return value changed, check the callers
- If an enum value was added, check the `switch`es
- If a column was added, look for the migration
- In backend code, also check concurrency, timeouts, security, N+1

### Pull request size and how to split one
Google says about 100 lines is reasonable and 1,000 is too large. The often-quoted 400-line figure comes from SmartBear's study at Cisco.

| How to split | Example |
| --- | --- |
| Separate refactoring from behaviour changes | Rename the package in its own PR |
| Expand/contract migration | Add column, backfill, then drop old one |
| Feature flag | Merge parts while the feature is off |

### Comment labels: TODO, NIT, OPTIONAL, FYI
Comment on the code, explain why and offer an alternative. Labels tell the author which comments block the merge.

| Label | Meaning | Blocks merge? |
| --- | --- | --- |
| `TODO` | Real bug, must fix | Yes |
| `NIT` | Small detail | No |
| `OPTIONAL` | Suggestion, author decides | No |
| `FYI` | Just so you know | No |

### Remember
- CI checks format, lint, ArchUnit rules and secrets.
- Reviewers give a first response within one working day.
- Praise specifically so the author knows what to keep.
- Block merges only on fast, reliable checks, and fix flaky ones at once.
### Interview points
- How many lines should a PR have? → The smaller the better; Google suggests about 100.
- What if a PR gets 30 formatting comments? → Run a formatter in CI and label matters of taste NIT.
- How do you fix slow reviews? → Split PRs, measure response time, spread reviewers with CODEOWNERS.
### Common mistakes
- Comments have no labels, so matters of taste block the merge too.
- Reading only the diff misses callers and `switch`es that should change.
- A hard 90% coverage threshold leads people to write empty tests.
::::

## AI produces PRs faster than people can review them

**When agents write code, PRs grow faster than reviewers can read, so some get approved without a careful look.**

A five-person team turns on coding agents:

- Weekly PRs go from 20 to 55, averaging 900 lines, with 2 days to first review.
- A 1,500-line PR gets approved after two minutes.
- A 40-line PR gets 30 comments about naming.

## Three common code review problems and their fixes

**Let machines check what machines can check and keep PRs small, because a reviewer can read only so much code carefully in a day.**

| Problem | Sign | Fix |
| --- | --- | --- |
| Approving without reading | 1,500-line PR approved in 2 minutes | split PRs, set a response-time target |
| Arguing over small details | 30 comments about naming | move rules to CI, label matters of taste `NIT` |
| Slow reviews | 2-day waits, one senior reviews everything | `CODEOWNERS`, measure time to first review |

### Splitting review work between CI, AI and people

Finding every bug is the job of tests and CI.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Peer review before merge | the default; anything touching money, security, schema | docs, small config with fast rollback |
| AI first pass | diff summaries, common bugs, missing tests | replacing human approval in high-risk areas |
| Blocking CI checks | fast, reliable checks: build, tests, format, secrets | slow, flaky checks, or ones needing judgment |

Give every comment one label. Only `TODO` (bug or risk) blocks a merge, and it must state the consequence and a fix. The others are `NIT` (small detail), `OPTIONAL` (suggestion), `FYI` (for information), `QUESTION` and `PRAISE`.

## Checking Java architecture rules with ArchUnit

**Turn the conventions reviewers keep repeating into ArchUnit tests, so CI checks them instead of a person.**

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

## Using AI in code review

**AI summarizes and suggests, but a person must confirm a bot's comment before it can block a merge.**

Hand to AI: summarizing the diff by risk area, drafting the PR description, proposing how to split a big PR, suggesting missing tests. Then check yourself:

- [ ] Bot comments carry labels too, and none blocks a merge without a human confirming it.
- [ ] An AI-drafted PR description matches the diff: every file it mentions is in the diff and vice versa.
- [ ] "No behavior change" comes with evidence: characterization tests written first, not just "tests still green".
- [ ] PRs over ~400 meaningful changed lines were asked to split, even when an agent wrote them.

## Exercises

### Exercise 1: Review an AI-written order search endpoint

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

"Tested manually" with a few real statuses exposes none of these. A reviewer also has to consider what happens on errors and under heavy load, beyond the case where everything works.
::::

### Exercise 2: Analyze a team's code review metrics

After three months with agents: median time to first review 31 hours; median PR 870 lines; 58% of PRs over 500 lines approved in under 5 minutes; 40% of comments about formatting and naming; one senior reviews 70% of PRs. Diagnose it and name three things to do this week.

::::deep[Solution 2]
This team has all three problems from the table near the top of the post.

1. Turn on blocking formatter and linter checks in CI, and label matters of taste `NIT`: most of that 40% disappears.
2. `CODEOWNERS` by directory; the senior is required only in high-risk areas.
3. A size convention (warn above 400 meaningful changed lines) for people and agents alike, written into `AGENTS.md`; target first review within one working day.

A 5-minute approval of a 500-line PR is a sign worth looking into. Ask the reviewer what they based the approval on before blaming anyone.
::::

## Summary

- Review protects quality and helps people learn; it doesn't replace tests.
- CI for hard rules, AI for the first pass, humans for design, behavior and risk.
- Only small PRs get really read; split with separate refactors, stacked PRs, feature flags.
- Every comment has a label; only `TODO` blocks, with a consequence and a fix.
- When you have to repeat a convention a second time, turn it into an automated CI check.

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
