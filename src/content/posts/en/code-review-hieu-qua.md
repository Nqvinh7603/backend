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

Review usually fails in one of two ways: as a formality (approving a 1,500-line PR in two minutes) or as a battlefield (thirty comments about naming, a week-long argument). This post covers goals, a checklist, the process, PR size, writing comments and tooling. [Part 2](/en/posts/code-review-bat-dong-va-review-mau) covers handling disagreements, plus two worked reviews of real code.

:::summary
- Two goals: quality control and growing people; as a side effect, the bus factor goes up.
- Read the PR description → tests → design files → details. Don't read only the diff.
- Small PRs get real reviews. Google: ~100 lines is reasonable, 1,000 is too large; 400 lines is SmartBear's study at Cisco.
- Label every comment: `TODO` blocks the merge; `NIT`, `OPTIONAL`, `FYI` don't.
- Comment on the code, not the person; explain why and offer an alternative.
- Whatever a machine can check goes in CI (formatting, lint, ArchUnit, secrets); humans handle design and behaviour.
- The #1 trap: unlabelled comments turn every matter of taste into a merge condition.

**Picture it:** review is like an editor reading a manuscript: the spell-checker handles typos, while the human asks "is the story right and easy to follow?"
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

## 1. What review is for

**Key idea:** to control quality and let people on the team learn from each other; it doesn't replace tests or impose personal taste.

| Goal | Covers |
| --- | --- |
| Product quality | Bugs, security holes, behaviour that doesn't match the requirement |
| Codebase quality | Design, maintainability, consistency: tests don't measure these |
| Growing people | Reviewer and author learn from each other |

A side effect: **knowledge spreads**, every piece of code has at least two people who understand it (a higher "bus factor"). Finding every bug is the job of tests and CI.

:::tradeoff[Review before merge, after merge, or pair programming]{level=senior}
| Approach | Gain | Cost |
| --- | --- | --- |
| **Before merge** (the GitHub/GitLab default) | Stops problems early, leaves a written discussion | Waiting time, a bottleneck |
| **After merge** | Never blocks | Problems may already be in production |
| **Pair/mob programming** | Instant feedback | Two people for one task, no written record |

Many teams mix them: pairing for hard parts, review before merge for money, security, schemas.
:::

::::deep[Bus factor, soft skills and review as teaching]
- Bus factor: how many people the team can lose before the project stalls. With two people per piece of code, one person's holiday doesn't stall the team.
- Hard skills are learning code and better ways to do things; soft skills are the author presenting a change and the reviewer giving feedback people actually want to hear.
- The codebase decides how fast the team moves six months from now. The reviewer learns code they didn't know, the author learns better ways to do things.
- The full mix: pairing for hard parts or new joiners; review before merge for anything touching money, security or schemas; "merge then review" for docs and small config changes.
- Review after merge suits small changes in high-trust teams with feature flags and fast rollback.
- Using review to teach newcomers (ask before telling, explain why, two or three key lessons per PR) is covered in the [mentoring post](/en/posts/mentoring-cho-senior-engineer).
::::

## 2. What to review: a checklist

**Key idea:** seven general items plus six for backends, read in the right order.

| General | Add for backends |
| --- | --- |
| Functionality, design, readability, consistency, tests, documentation, **calling out good things** | Concurrency/transactions, failures and timeouts, security, performance, data compatibility, observability |

Reading order: the **PR description** (the goal) → the **tests** (the intended behaviour) → the **design-heavy files** (interfaces, entities, migrations) → the details.

::::deep[The full Java/Spring checklist, with questions and examples]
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
::::

:::pitfall[Reading only the diff misses bugs in the code that didn't change]{level=mid}
A diff doesn't show the places that **should have changed with it**: callers when a return value changes, every `switch` when an enum gains a value, a migration for a new column, the DTO and API docs for a changed entity. Open the IDE ("find usages") and check the call sites.
:::

::::deep[Reading order and readability]
- Reading in GitHub's file order pulls you into details before you understand the whole.
- The review tool has "find usages" too; use it when a change touches a public method or a shared type.
- What a reviewer looks at when judging readability: [Code that humans and AI can read: naming, functions and control flow](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
::::

## 3. The process

**Key idea:** the author carries most of the responsibility; small changes get peer review, big ones group review.

Peer review: asynchronous on the MR, one (or two) reviewers. Group review: the author walks the team through the design and the risky parts. For architectural changes, get a design doc approved **before** writing code.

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

**The author:** re-reads the diff first, writes a description (why, what changed, how it was tested, risks and rollback), and assigns reviewers only once CI is green.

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

**The reviewer:** reads with the checklist and answers **quickly**. Google sets one business day as the upper bound for the first response; many teams aim for a few hours.

::::deep[Why self-review, green CI and fast responses]
- Approving the design doc first keeps the code review from turning into a design debate. Group review is for the people affected.
- Self-review catches most trivial issues: forgotten debug logs, stray files.
- Nobody should read code that doesn't compile.
- The same holds for code an AI agent wrote: the author verifies it before asking for review.
- Slow reviews push authors onto other work, force a context reload later, and encourage big PRs ("I'll be waiting anyway").
- The author's side: [Git and commit conventions](/en/posts/git).
::::

## 4. Change size

**Key idea:** small changes get reviewed faster and more carefully, and end up as better code; "Google: about 250 lines, keep it under 400" is misattributed.

:::pitfall[The "Google 250 lines" figure is misattributed]{level=mid}
| Source | What it says |
| --- | --- |
| **Google** (eng-practices, "small CLs") | About **100 lines** is usually reasonable, **1,000 lines** usually too large, at the reviewer's discretion |
| **SmartBear at Cisco** | **200–400 lines**: defect detection drops noticeably beyond ~400 lines, an inspection rate of ~500 lines per hour, or 60–90 minutes |

Both conclude that smaller is better; when you quote them, cite the right source.
:::

| Split | How |
| --- | --- |
| Separate refactoring from behaviour | PR 1 renames, moves files; PR 2 adds the logic |
| Stacked PRs | PR 2 is based on PR 1's branch |
| Feature flags | Merge parts while switched off |
| Migrations via expand/contract | One PR per step |
| Generated changes | Reformatting, generated code, library upgrades: their own PR |

:::tradeoff[One big PR or a stack of small ones]{level=mid}
| | One big PR | Many small PRs |
| --- | --- | --- |
| Gain | The whole picture at once, no branches to juggle | Each gets a careful 15–30 minute review, merges early, small conflicts |
| Cost | Slow, shallow reviews, risk lands in one merge, partial rollback is hard | Rebasing the stack when the first PR changes, reviewers can lose the big picture |

Middle ground: one design doc or issue stating where it's heading, then a stack of small PRs pointing back to it.
:::

::::deep[Splitting in detail]
- A refactoring PR is quick to review: reviewers only check "nothing changed"; it covers renames, moved files, extracted methods.
- Stacked PRs: each reviewed separately. Feature flags: turn on when complete. Separating refactoring: old tests still green.
- Generated changes cover reformatting the repo, generated code, library upgrades; call them out in the description.
- Full expand/contract: add the new column (expand), deploy code that writes both, backfill, switch reads to the new column, and only then drop the old one (contract).
::::

## 5. Attitude and how to write comments

**Key idea:** be polite, contribute, educate rather than criticise; label every comment.

| Principle | Example |
| --- | --- |
| On the **code**, not the **person** | "what happens if this gets `null`?", not "didn't you think about null?" |
| **Explain why** | Link the docs or an old bug |
| **Offer an alternative** | A code suggestion the author applies with one click |
| **Ask when unsure** | "my understanding is X, is that right?" |
| **Praise specifically** | So the author knows what to keep doing |

| Label | Meaning | Blocks merge? |
| --- | --- | --- |
| `TODO` | A real bug or risk; must be fixed | Yes |
| `NIT` | A small detail (naming, formatting) | No |
| `OPTIONAL` | A suggestion; the author decides | No |
| `FYI` | Information only; no action needed | No |

I add two more: `QUESTION` (needs an answer, not yet a change request) and `PRAISE` (something good).

::::deep[Weak vs better comments, and Conventional Comments]
| Weak comment | Better comment |
| --- | --- |
| "This is wrong." | "TODO: this field isn't `final`, so `@RequiredArgsConstructor` leaves it out of the constructor, Spring never injects it, and the first request NPEs. Suggest adding `final`." |
| "Why not Optional?" | "OPTIONAL: returning `Optional<Booking>` forces callers to handle the missing case instead of forgetting a `null` check. Not required in this PR." |
| "Terrible name." | "NIT: `aDays` is a bit cryptic; would `availableNights` read better?" |
| (nothing about the good parts) | "PRAISE: the test that reproduces two parallel bookings is great, I'm going to reuse that approach." |

:::til[Conventional Comments: label, decoration and subject on one line]{level=mid}
Conventional Comments is a public convention for review comments in the form `label (decoration): subject`, e.g. `issue (blocking): field isn't final so it's never injected`, `suggestion (non-blocking): ...`, `nitpick: ...`, `question: ...`, `praise: ...`. The decoration separates "what kind of feedback" from "does it block the merge".

The four common labels map roughly: TODO → `issue (blocking)`, NIT → `nitpick`, OPTIONAL → `suggestion (non-blocking)`, FYI → `note`. Either set works, as long as the whole team uses the same one and it's written in the contributing guide.
:::
::::

:::pitfall[Unlabelled comments turn every suggestion into a merge condition]{level=mid}
Authors (especially new ones) fix matters of taste too, and PRs get held for extra rounds. When only non-blocking comments remain, approve with "LGTM, a few NITs up to you".
:::

::::deep[Contributing and replying to comments]
- The link can be docs, an article, an old bug. Code suggestions are a GitHub/GitLab feature. Specific praise is not a courtesy.
- "Contribute" means offering a better way, not just pointing out what's wrong.
- Asking when unsure often surfaces information the reviewer didn't have.
- Without labels, reviewers can't tell whether an ignored comment was rejected or missed.
- The author replies to each comment: done, or why not.
::::

## 6. Tooling: let machines say what machines can say

**Key idea:** anything a machine can check goes in CI; block on checks that are fast and certain, warn on checks that need judgement.

| Kind (Spring Boot repo) | Tools |
| --- | --- |
| Formatting | Spotless (google-java-format, palantir-java-format) |
| Lint, static analysis | Checkstyle, Error Prone, SpotBugs, PMD; SonarQube for aggregation and a quality gate |
| Architecture | ArchUnit: dependency rules written as tests |
| Dependencies, secrets | Dependabot/Renovate, OWASP Dependency-Check, gitleaks |
| Tests, coverage | JaCoCo, diff coverage |
| Platform | `CODEOWNERS` to auto-assign reviewers; branch protection; a PR description template |

ArchUnit catches exactly the bug in the worked review in [part 2](/en/posts/code-review-bat-dong-va-review-mau), and keeps controllers off repositories (needs the `archunit-junit5` dependency; not run for this post):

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

:::tradeoff[How much should machines block a merge?]{level=senior}
| | Block a lot | Block little, warn a lot |
| --- | --- | --- |
| Gain | Nobody nags about trivia | Flexible |
| Cost | Slow or flaky checks make people hate CI; a hard coverage threshold (say 90%) breeds empty tests | Warnings that don't block get ignored |

Block build, tests, formatting, secrets; warn on code smells and diff coverage; fix flaky checks immediately.
:::

::::deep[What each tool catches, and rules for the team's architecture]
- Spotless runs in CI: nobody comments on whitespace again.
- Checkstyle: conventions. Error Prone: wrong-type comparisons, ignored return values. SpotBugs and PMD: nulls, unclosed resources, broken synchronisation.
- Dependabot or Renovate for upgrades; OWASP Dependency-Check or the platform's scanner for CVEs; gitleaks to stop committed secrets.
- Diff coverage (coverage on the changed lines) is more useful than one number for the whole repo.
- `CODEOWNERS` assigns reviewers by directory. Branch protection: no direct pushes, green CI, N approvals.
- Blocking a lot means formatting, lint, tests, minimum coverage, a quality gate. Flaky checks: fix them instead of rerunning until green.
- Once the team has picked an architecture (layered, hexagonal, clean), write its dependency rules as ArchUnit tests instead of relying on reviewers' eyes; sample rules for each style are in [Codebase architecture](/en/posts/kien-truc-layered-hexagonal-clean).
::::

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

::::deep[Answer to Exercise 1: seven labelled comments]
1. **TODO**: concatenating `status` and `from` into SQL is SQL injection (`status=' OR '1'='1`). Use `JdbcTemplate`'s `?` parameters (or `NamedParameterJdbcTemplate`), and parse `from` into a `LocalDate` in the controller so bad input is rejected with a 400.
2. **TODO**: `catch (Exception e) { return List.of(); }` turns every failure (database down, a bug) into "no orders", so neither users nor on-call know anything went wrong. Remove the catch and let the global handler return a 500 and log it (see [Error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)).
3. **TODO**: `SimpleDateFormat` isn't thread-safe, and here it's a `static` field shared by every request: under load you'll get wrong dates or exceptions. Use `DateTimeFormatter` (immutable and thread-safe) with `java.time`.
4. **TODO**: calling `items.findByOrderId` in the loop is an N+1: 500 orders means 501 queries. Load all items in one query (`WHERE order_id IN (...)`) and group them with a `Map`.
5. **TODO**: no pagination and `SELECT *`: a common status could return hundreds of thousands of rows. Add a `limit` with a maximum and select only the needed columns.
6. **NIT**: query logic lives in the controller; move it to a service/repository so it can be tested on its own.
7. **QUESTION**: `status` accepts any string; is there a fixed list of valid values? If so, use an enum so Spring rejects unknown values.
::::

### Exercise 2: Split a 1,400-line PR

Task: a "pay with e-wallet" PR contains: renaming the `payment` package to `billing` (600 lines, all imports), a migration adding a `wallet_transaction` table, a client for the wallet API, a callback-handling service, a new endpoint, and reformatting of some old files. Propose a split.

::::deep[Answer to Exercise 2: six stacked PRs]
1. A package-rename PR: renames only, no behaviour change; reviewed as "CI green, diff is only imports".
2. A separate formatting PR (or turn on Spotless for the whole repo in its own PR).
3. A migration PR for the new table (unused yet, safe to deploy first).
4. The wallet client + adapter + tests against a fake server (WireMock).
5. The callback service + endpoint behind a disabled feature flag.
6. A PR enabling the flag for a small group.

PR (4) onwards point back to the parent issue. Each PR stays under roughly 300 meaningful changed lines and can be reviewed in one short sitting.
::::

## Remember

- [ ] Two goals: quality and people; review doesn't replace tests.
- [ ] Read description → tests → design → details; open the call sites too.
- [ ] Google: 100 / 1,000 lines; SmartBear at Cisco: ~400 lines, 60–90 minutes.
- [ ] Split PRs: separate refactoring, stacked PRs, feature flags, expand/contract.
- [ ] Every comment has a label, a consequence and a fix; only `TODO` blocks the merge.
- [ ] CI blocks on fast, certain checks; fix flaky checks immediately.

Further reading for the AI era: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet), a risk-based checklist and automated gates for agent-opened PRs.

## Useful phrases for interviews

- "I review the description and the tests first, so I know what the change is supposed to do before I read the code."
- "Every comment gets a label, so the author knows which ones block the merge."
- "This is a TODO because the first request will hit a NullPointerException; here's a suggested fix."
- "Anything a machine can check, we check in CI, so humans can focus on design and behaviour."
- "Smaller PRs get better reviews, so we split refactoring from behaviour changes."
- "We aim for a first response within a few hours, and at most one business day."
- "Google's guide says about a hundred lines is reasonable; the four-hundred-line figure comes from the SmartBear study."
- "Reading only the diff misses the call sites that should have changed too."
