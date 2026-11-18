---
title: "Code review: goals, a checklist, the process and writing comments"
description: "Code review for backend teams: what review is for, a checklist for Java/Spring, peer and group review, PR size (and a figure that's often misattributed), labelled TODO/NIT/OPTIONAL/FYI comments, and what to leave to CI."
date: 2026-11-18
area: devops-tooling
level: senior
kind: concept
series: backend-advanced
tags: [code-review, pull-request, review-comments, static-analysis, archunit]
---

> **Code review** series: **1. Goals, process and writing comments** · [2. Resolving disagreements and worked reviews](/en/posts/code-review-bat-dong-va-review-mau)

Nearly every team does code review, but few do it well. Two failure modes are common: review as a formality (skim, approve a 1,500-line PR in two minutes), and review as a battlefield (thirty comments about naming, a week-long argument, new joiners afraid to open PRs). Both are expensive: the first lets bugs reach production, the second slows the whole team down and makes people reluctant to change code.

This post collects what it takes for review to be useful: what it's for, what to look at, the process, change size, how to write comments, and tooling. [Part 2](/en/posts/code-review-bat-dong-va-review-mau) covers what to do when reviewer and author disagree, plus two worked reviews of real code from the course.

Related: [Git and commit conventions](/en/posts/git) for the author's side; [Clean code: naming, functions and control flow](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) for what a reviewer looks at when judging readability.

## 1. What review is for

Two goals, both important:

1. **Quality control**, at two levels. **Product** quality: bugs, security holes, behaviour that doesn't match the requirement. **Codebase** quality: design, maintainability, consistency; things tests don't measure but that decide how fast the team moves six months from now.
2. **Growing people.** Hard skills: the reviewer learns code they didn't know, the author learns better ways to do things. Soft skills: the author practises presenting a change (writing the description, explaining choices), the reviewer practises listening and giving feedback people actually want to hear.

A valuable side effect: **knowledge spreads**. Every piece of code has at least two people who understand it, so one person's holiday doesn't stall the team (a higher "bus factor").

Review is **not** for finding every bug (that's what tests and CI are for), and it's not for imposing personal taste on someone else's code.

:::tradeoff[Review before merge, after merge, or pair programming]{level=senior}
- **Review before merge** (the GitHub/GitLab default): stops problems before they reach the main branch and leaves a written discussion. The price: waiting time, and a bottleneck if reviewers are slow.
- **Review after merge** (ship, then review; used for small changes in high-trust teams with feature flags and fast rollback): never blocks, but problems are already on main and possibly in production.
- **Pair/mob programming**: review happens continuously while writing, with instant feedback, but costs two people for one task and leaves no written record.
Many teams mix them: pairing for hard parts or new joiners, review before merge for anything touching money, security or schemas, and "merge then review" for docs and small config changes.
:::

## 2. What to review: a checklist

The course lists seven items: functionality, design, readability, consistency, tests, documentation, and **calling out good things**. For Java/Spring backends I extend that into the table below, with concrete questions to ask while reading:

| Aspect | Questions | Backend example |
| --- | --- | --- |
| Functionality | Does it do what was asked? Edge cases? | A 0-night booking, check-in today, guests equal to capacity |
| Design | Is it in the right layer? More complex than needed? | Business logic in the controller; an interface with one implementation |
| Readability | Can someone else understand it without asking? | A variable called `aDays`, a 200-line method, comments saying "what" instead of "why" |
| Consistency | Does it follow the repo's conventions? | Response envelope, error codes, endpoint naming |
| Tests | Do tests check behaviour, including failures? | Happy path only; mocking the very thing under test |
| Docs | Do README, API docs or ADRs need updating? | A new endpoint missing from OpenAPI |
| Concurrency, transactions | What if two requests arrive at once? How far does the transaction reach? | `SELECT ... FOR UPDATE` without `ORDER BY`; an HTTP call inside a transaction |
| Failures and timeouts | What if a dependency is slow or down? | No timeout; retries that aren't idempotent |
| Security | Is input validated? Is data exposed? | String concatenation into SQL; card numbers in logs; no ownership check |
| Performance | N+1, unindexed queries, loading whole tables? | `findAll()` then filtering in Java |
| Data and compatibility | Will the migration run on a large table? Do old API clients still work? | Adding a `NOT NULL` column without a default; renaming a JSON field |
| Observability | If it fails, are the logs and metrics enough to investigate? | `catch (Exception e) {}`; logs without a request id |
| Good things | Anything worth learning from? | A test reproducing a race condition; a very clear function name |

Reading order matters too: the **PR description** (to know the goal), the **tests** (to know the intended behaviour), the **design-heavy files** (interfaces, entities, migrations), and only then the details. Reading top to bottom in GitHub's file order pulls you into details before you understand the whole.

:::pitfall[Reading only the diff misses bugs in the code that didn't change]{level=mid}
A diff shows the lines that changed, not the places that **should have changed with them**. Changing what a method returns without looking at its callers; adding an enum value without checking every `switch` on that enum; adding a column with no migration; changing an entity without updating the DTO and the API docs. When a change touches a public method or a shared type, open the IDE (or the review tool's "find usages") and check the call sites instead of reading only the diff page.
:::

## 3. The process

The course splits changes in two:

- **Minor change → peer review**: one (or two) reviewers read the MR and comment asynchronously.
- **Major change → group review**: the author walks the group (or the people affected) through it in a session, covering the design and the risky parts. For architectural changes, ideally a design doc is approved **before** any code is written, so the code review doesn't turn into a design debate.

The steps, paraphrasing the course's flow:

```mermaid
flowchart TD
  A[Author finishes the feature/bugfix] --> B[Self-review the diff, write an MR description with context]
  B --> C{CI build and tests green?}
  C -- no --> A
  C -- yes --> D{Major change?}
  D -- no --> E[Assign reviewers: peer review]
  D -- yes --> F[Schedule a group review]
  E --> G[Reviewers read with a checklist, leave labelled comments]
  F --> G
  G --> H{Any blocking comments?}
  H -- yes --> I[Author applies agreed fixes, answers every comment]
  I --> G
  H -- no --> J[Reviewer approves, merge]
```

**The author** carries most of the responsibility for a good review:

- Re-read your own diff before assigning anyone. Most trivial issues (forgotten debug logs, stray files) get caught here.
- Write a description with enough context: why, what changed, how it was tested, risks and how to roll back. A template:

```markdown
## Why
Bookings get duplicated when clients retry (ticket BOOK-142).

## Changes
- Add UNIQUE(request_id) to the booking table (migration V42, index created CONCURRENTLY).
- The service returns the existing booking when it sees a known request_id.

## Testing
- Integration test: two parallel requests with the same request_id -> 1 booking, 2 identical responses.
- Ran the migration on a staging copy of the data: 38 seconds, no table lock.

## Risk and rollback
- Existing data had 12 duplicate request_ids: merged in V41. Rollback: drop the index; old code still works.
```

- Only assign reviewers once CI is green: nobody should spend time reading code that doesn't compile.

**The reviewer** reads with the checklist and answers **quickly**. Google's guide puts the upper bound at one business day for the first response; many teams aim for a few hours. Slow reviews push authors onto other work, make them reload context when they come back, and encourage big PRs ("I'll be waiting anyway").

## 4. Change size

Small changes get reviewed faster and more carefully, and end up as better code. The course slide says "Google: about 250 lines per review, keep it under 400". The idea is right, but the figures need their sources fixed:

:::pitfall[The "Google 250 lines" figure is misattributed]{level=mid}
Google's code review guide (eng-practices, "small CLs") says about **100 lines** is usually a reasonable size for a change and **1,000 lines** is usually too large, at the reviewer's discretion. The **200–400 lines** figure comes from a different source (a SmartBear study at Cisco): defect detection drops noticeably once a single review goes beyond about 400 lines, an inspection rate of about 500 lines per hour, or 60–90 minutes. Both reach the same conclusion: smaller is better. When you quote them in team docs, cite the right source.
:::

Ways to split a big change:

- **Separate refactoring from behaviour changes.** PR 1 renames, moves files, extracts methods (no behaviour change, old tests still green); PR 2 adds the logic. Reviewers get through PR 1 quickly because they only check "nothing changed".
- **Stacked PRs**: PR 2 is based on PR 1's branch, each reviewed separately.
- **Feature flags**: merge parts while switched off, turn on when complete.
- **Migrations on their own, using expand/contract**: add the new column (expand), deploy code that writes both, backfill, switch reads to the new column, and only then drop the old one (contract), one PR per step.
- **Generated changes** (reformatting the repo, generated code, library upgrades) in their own PR, called out in the description.

:::tradeoff[One big PR or a stack of small ones]{level=mid}
- **One big PR**: the reviewer sees the whole picture at once and nobody manages several branches. But reviews get slow and shallow, risk lands in one merge, and partial rollback is hard.
- **Many small PRs**: each gets a careful 15–30 minute review, merges early, and conflicts stay small. The cost: rebasing the stack when the first PR changes, and reviewers can lose sight of the big picture, so the first PR (or the stack's description) must state where it's heading.
A middle ground: one design doc or issue describing the whole thing, then a stack of small PRs pointing back to it.
:::

## 5. Attitude and how to write comments

Three principles about attitude from the course: **be polite**, **contribute** (offer a better way, not just point out what's wrong), **educate rather than criticise**. In practice:

- Comment on the **code**, not the **person**: "what happens if this gets `null`?" rather than "didn't you think about null?".
- **Explain why**, with a link if there is one (docs, an article, an old bug).
- **Offer an alternative**, ideally as a code suggestion (GitHub/GitLab let the author apply it with one click).
- **Ask when unsure**: "my understanding is X, is that right?" often surfaces information the reviewer didn't have.
- **Praise specifically** when something is good. Not as a courtesy: it tells the author what to keep doing.

**Label your comments** so the author knows how much each one matters. The course uses four labels:

| Label | Meaning | Blocks merge? |
| --- | --- | --- |
| `TODO` | A real bug or risk; must be fixed | Yes |
| `NIT` | A small detail (naming, formatting) | No |
| `OPTIONAL` | A suggestion; the author decides | No |
| `FYI` | Information only; no action needed | No |

I add two more I use a lot: `QUESTION` (needs an answer, not yet a change request) and `PRAISE` (something good).

| Weak comment | Better comment |
| --- | --- |
| "This is wrong." | "TODO: this field isn't `final`, so `@RequiredArgsConstructor` leaves it out of the constructor, Spring never injects it, and the first request NPEs. Suggest adding `final`." |
| "Why not Optional?" | "OPTIONAL: returning `Optional<Booking>` forces callers to handle the missing case instead of forgetting a `null` check. Not required in this PR." |
| "Terrible name." | "NIT: `aDays` is a bit cryptic; would `availableNights` read better?" |
| (nothing about the good parts) | "PRAISE: the test that reproduces two parallel bookings is great, I'm going to reuse that approach." |

:::til[Conventional Comments: label, decoration and subject on one line]{level=mid}
Conventional Comments is a public convention for review comments in the form `label (decoration): subject`, e.g. `issue (blocking): field isn't final so it's never injected`, `suggestion (non-blocking): ...`, `nitpick: ...`, `question: ...`, `praise: ...`. The decoration separates "what kind of feedback" from "does it block the merge". The course's TODO/NIT/OPTIONAL/FYI map roughly onto `issue (blocking)`, `nitpick`, `suggestion (non-blocking)` and `note`. Either set works, as long as the whole team uses the same one and it's written in the contributing guide.
:::

:::pitfall[Unlabelled comments turn every suggestion into a merge condition]{level=mid}
When comments don't state their weight, authors (especially new ones) assume every comment must be addressed, including matters of taste. The result: PRs held for extra rounds over things that don't matter, while reviewers can't tell whether an ignored comment was rejected or missed. Label every comment, approve with "LGTM, a few NITs up to you" when only non-blocking ones remain, and have the author reply to each comment (done, or why not).
:::

## 6. Tooling: let machines say what machines can say

Anything a machine can check, let a machine check, so humans can focus on design and behaviour. For a Spring Boot repo:

- **Formatting**: Spotless with google-java-format or palantir-java-format, run in CI. Nobody needs to comment on whitespace again.
- **Linting and static analysis**: Checkstyle (conventions), Error Prone (compile-time bug patterns: wrong-type comparisons, ignored return values), SpotBugs and PMD (nulls, unclosed resources, broken synchronisation), SonarQube for aggregation and a quality gate.
- **Architecture**: ArchUnit turns rules into tests, e.g. controllers don't call repositories, or a rule that catches exactly the bug in the worked review in [part 2](/en/posts/code-review-bat-dong-va-review-mau) (needs the `archunit-junit5` dependency; not run for this post):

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

- **Dependencies and secrets**: Dependabot or Renovate for upgrades, OWASP Dependency-Check or the platform's scanner for CVEs, gitleaks to stop committed secrets.
- **Tests and coverage**: JaCoCo coverage on the changed lines (diff coverage) is more useful than one number for the whole repo.
- **Platform**: `CODEOWNERS` to auto-assign reviewers by directory, branch protection (no direct pushes, green CI required, N approvals required), a PR description template.

:::tradeoff[How much should machines block a merge?]{level=senior}
- **Block a lot** (formatting, lint, tests, minimum coverage, a quality gate): nobody has to nag about trivia, and the baseline stays stable. But slow or flaky checks make people hate CI and look for ways around it, and a hard coverage threshold (say 90%) breeds tests that assert nothing just to hit the number.
- **Block little, warn a lot**: flexible, but warnings that don't block get ignored over time.
In practice: block what's fast and certain (build, tests, formatting, secrets), warn on what needs judgement (code smells, diff coverage), and fix flaky checks immediately instead of rerunning until green.
:::

## Exercises

### Exercise 1: Write labelled comments for a piece of code

Task: review the code below as if on a real MR: find the problems, label them, and write comments with consequences and fixes.

```java
@RestController
@RequiredArgsConstructor
public class OrderController {
    private final JdbcTemplate jdbc;
    private final OrderItemRepository items;
    private static final SimpleDateFormat FMT = new SimpleDateFormat("yyyy-MM-dd");

    @GetMapping("/orders")
    public List<OrderDto> search(@RequestParam String status, @RequestParam String from) {
        try {
            String sql = "SELECT * FROM orders WHERE status = '" + status + "' AND created_at >= '" + from + "'";
            List<Order> orders = jdbc.query(sql, new BeanPropertyRowMapper<>(Order.class));
            List<OrderDto> result = new ArrayList<>();
            for (Order o : orders) {
                result.add(new OrderDto(o.getId(), FMT.format(o.getCreatedAt()), items.findByOrderId(o.getId())));
            }
            return result;
        } catch (Exception e) {
            return List.of();
        }
    }
}
```

Answer (the comments I'd write):

1. **TODO**: concatenating `status` and `from` into SQL is SQL injection (`status=' OR '1'='1`). Use `JdbcTemplate`'s `?` parameters (or `NamedParameterJdbcTemplate`), and parse `from` into a `LocalDate` in the controller so bad input is rejected with a 400.
2. **TODO**: `catch (Exception e) { return List.of(); }` turns every failure (database down, a bug) into "no orders", so neither users nor on-call know anything went wrong. Remove the catch and let the global handler return a 500 and log it (see [Error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)).
3. **TODO**: `SimpleDateFormat` isn't thread-safe, and here it's a `static` field shared by every request: under load you'll get wrong dates or exceptions. Use `DateTimeFormatter` (immutable and thread-safe) with `java.time`.
4. **TODO**: calling `items.findByOrderId` in the loop is an N+1: 500 orders means 501 queries. Load all items in one query (`WHERE order_id IN (...)`) and group them with a `Map`.
5. **TODO**: no pagination and `SELECT *`: a common status could return hundreds of thousands of rows. Add a `limit` with a maximum and select only the needed columns.
6. **NIT**: query logic lives in the controller; move it to a service/repository so it can be tested on its own.
7. **QUESTION**: `status` accepts any string; is there a fixed list of valid values? If so, use an enum so Spring rejects unknown values.

### Exercise 2: Split a 1,400-line PR

Task: a "pay with e-wallet" PR contains: renaming the `payment` package to `billing` (600 lines, all imports), a migration adding a `wallet_transaction` table, a client for the wallet API, a callback-handling service, a new endpoint, and reformatting of some old files. Propose a split.

Answer: (1) a package-rename PR, renames only, no behaviour change, reviewed as "CI green, diff is only imports"; (2) a separate formatting PR (or turn on Spotless for the whole repo in its own PR); (3) a migration PR for the new table (unused yet, safe to deploy first); (4) the wallet client + adapter + tests against a fake server (WireMock); (5) the callback service + endpoint behind a disabled feature flag; (6) a PR enabling the flag for a small group. PR (4) onwards point back to the parent issue. Each PR stays under roughly 300 meaningful changed lines and can be reviewed in one short sitting.

## Interview questions

### Junior

:::interview[What is code review for?]{level=junior}
Quality control (bugs, security, design and maintainability of the codebase) and growing people (reviewer and author learn from each other, and practise presenting and listening). Knowledge spreading through the team comes with it. Review doesn't replace tests and isn't the place to impose personal taste.
:::

:::interview[What do you do before sending a PR for review?]{level=junior}
Re-read my own diff, remove debug code, run the tests and make sure CI is green, and write a description covering why, what changed, how it was tested, risks and rollback. Keep the PR small and focused on one thing; refactoring and formatting go in separate PRs.
:::

:::interview[What do the TODO, NIT, OPTIONAL and FYI labels mean in review comments?]{level=junior}
TODO is a problem that must be fixed before merging; NIT is a small non-blocking detail; OPTIONAL is a suggestion the author decides on; FYI is information only. Labels tell the author which comments are merge conditions and keep reviewers from accidentally blocking a PR over taste.
:::

### Mid

:::interview[Reviewing a backend PR, what do you look at beyond "does it work"?]{level=mid}
Concurrency and transaction scope (two requests at once, side effects inside transactions), failures and timeouts of dependencies, security (input, authorisation, sensitive data in logs), performance (N+1, missing indexes, no pagination), compatibility (migrations on large tables, API changes), observability (logs, metrics), and whether the tests cover failure cases.
:::

:::interview[How big should a PR be, and why?]{level=mid}
Google's guide considers about 100 lines reasonable and 1,000 usually too large; a SmartBear study at Cisco found defect detection drops once a review exceeds about 400 lines or 60–90 minutes. The exact number matters less than the principle: small PRs get careful, fast reviews; big PRs get skimmed.
:::

:::interview[A reviewer leaves 30 comments about naming and formatting. How do you fix that at team level?]{level=mid}
Move whatever a machine can check into machines: a formatter, Checkstyle, naming conventions in the contributing guide, all run in CI. Agree on comment labels so taste is a non-blocking NIT. Talk to the reviewer privately about focusing on design and behaviour. Formatting comments on PRs should all but disappear.
:::

### Senior

:::interview[How do you keep code review from becoming the team's bottleneck?]{level=senior}
Keep PRs small; set a response-time target (a few hours, at most a business day) and track it; use `CODEOWNERS` to auto-assign and spread load; allow approving with NITs; automate whatever machines can check; pair with new joiners instead of many review rounds; for low-risk changes, allow merge-then-review. Measure PR cycle time so you see the problem instead of guessing.
:::

:::interview[Which rules do you put in CI to reduce reviewers' work on a Spring Boot codebase?]{level=senior}
A formatter (Spotless), Checkstyle, Error Prone or SpotBugs, tests and diff coverage, dependency and secret scanning, and architecture rules in ArchUnit: controllers don't call repositories, fields in `@Service` classes are `final`, the domain package doesn't depend on web. Block on checks that are fast and certain; warn on ones that need judgement; fix flaky checks immediately.
:::

## Useful phrases for interviews

- "I review the description and the tests first, so I know what the change is supposed to do before I read the code."
- "Every comment gets a label, so the author knows which ones block the merge."
- "This is a TODO because the first request will hit a NullPointerException; here's a suggested fix."
- "Anything a machine can check, we check in CI, so humans can focus on design and behaviour."
- "Smaller PRs get better reviews, so we split refactoring from behaviour changes."
- "We aim for a first response within a few hours, and at most one business day."
- "Google's guide says about a hundred lines is reasonable; the four-hundred-line figure comes from the SmartBear study."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
