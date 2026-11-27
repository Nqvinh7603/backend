---
title: "Code review when AI writes most of the code: goals, small PRs and labelled comments"
description: "What review is for when PRs arrive faster than people can read them: splitting the work between CI, AI and human reviewers, PR size (and a figure that's often misattributed), a Java/Spring checklist, peer and group review, labelled TODO/NIT/OPTIONAL/FYI comments."
date: 2026-11-18
area: devops-tooling
level: senior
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
  A --> H["Human: design,<br/>behaviour, risk"]
  H --> G["Merge"]
```

- Review has two goals: keep quality up and let people on the team learn from each other; it doesn't replace tests.
- AI raises the number of PRs, not reviewers' attention; machines and AI take the repetitive part, people the judgement.
- Only small PRs get a real read. Google: ~100 lines is reasonable, 1,000 too large; 400 lines is SmartBear's Cisco figure.
- Read description → tests → design files → details, and open the places that should have changed too.
- Every comment has a label: `TODO` blocks the merge; `NIT`, `OPTIONAL`, `FYI` don't.

**Read on if:** your team's PRs wait more than a day for review, or you have approved a 1,500-line PR in two minutes.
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

## 1. The real problem

A team of five turns on a coding agent: PRs per week go from 20 to 55, averaging 900 lines, and the wait for a first review hits 2 days. One 1,500-line PR is approved after two minutes; another 40-line PR gets 30 comments about naming.

## 2. Why review breaks

**Key idea:** a reviewer's attention is fixed and the volume of code isn't; review breaks when people read what a machine could read, or too much at once.

```mermaid
flowchart LR
  V["More PRs, more lines"] --> Q["Long review queue"]
  Q --> B["Bigger PRs<br/>(I'll be waiting anyway)"]
  B --> S["Skimming, rubber-stamp approvals"]
  S --> D["Bugs reach production"]
  T["Unlabelled taste comments"] --> W["Rounds of arguing"]
  W --> Q
```

Review has two goals: **quality** (product and codebase) and **people** (reviewer and author learn from each other, a higher bus factor). Finding every bug is the job of tests and CI.

| Failure | Symptom | Root cause | Fix |
| --- | --- | --- | --- |
| Formality | 1,500-line PR approved in 2 minutes | PRs too big, long queue | Split PRs, set a response-time target |
| Battlefield | 30 comments about naming | People doing the formatter's job; unlabelled comments | Move the rules into CI, taste is a `NIT` |
| Bottleneck | 2-day wait, one senior reviews everything | Nobody shares the load, nothing measured | `CODEOWNERS`, measure time to first review |

These failures look the same in every language, whether a person or an agent wrote the PR.

## 3. Mental model

**Key idea:** each layer checks what it checks best: CI the hard rules, AI the first pass, people design, behaviour and risks that can't be undone.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Peer review before merge | the default; anything touching money, security, schemas | docs, small config changes in a high-trust team with fast rollback |
| Group review | big changes, several teams affected | small fixes; design debates with no design doc yet |
| Pair/mob programming | hard parts, new joiners | repetitive work; when you need a written record |
| AI first-pass review | summarising the diff, common bugs, missing tests | replacing a human sign-off on high-risk areas |
| Blocking merges in CI | fast, certain checks: build, tests, formatting, secrets | slow, flaky or judgement checks (a hard 90% coverage bar) |

## 4. In practice

**Key idea:** small PRs, labelled comments, and the team's rules written as tests so nobody has to repeat them.

| Label | Meaning | Blocks merge? |
| --- | --- | --- |
| `TODO` | A real bug or risk; must be fixed | Yes |
| `NIT` | A small detail (naming, formatting) | No |
| `OPTIONAL` | A suggestion; the author decides | No |
| `FYI` | Information only; no action needed | No |

I add two more: `QUESTION` (needs an answer, not yet a change request) and `PRAISE` (something good). Every `TODO` states the consequence and a fix.

Rules reviewers keep repeating become ArchUnit tests (needs the `archunit-junit5` dependency):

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

The first rule catches exactly the bug in the worked review in [part 2](/en/posts/code-review-bat-dong-va-review-mau). Other languages: dependency-cruiser for TypeScript, import-linter for Python, a custom linter for Go.

::::deep[What review is for: bus factor and review as teaching]
| Goal | Covers |
| --- | --- |
| Product quality | Bugs, security holes, behaviour that doesn't match the requirement |
| Codebase quality | Design, maintainability, consistency: tests don't measure these |
| Growing people | Reviewer and author learn from each other |

A side effect: **knowledge spreads**, every piece of code has at least two people who understand it (a higher "bus factor").

:::tradeoff[Review before merge, after merge, or pair programming]{level=senior}
| Approach | Gain | Cost |
| --- | --- | --- |
| **Before merge** (the GitHub/GitLab default) | Stops problems early, leaves a written discussion | Waiting time, a bottleneck |
| **After merge** | Never blocks | Problems may already be in production |
| **Pair/mob programming** | Instant feedback | Two people for one task, no written record |

Many teams mix them: pairing for hard parts, review before merge for money, security, schemas.
:::

- Bus factor: how many people the team can lose before the project stalls. With two people per piece of code, one person's holiday doesn't stall the team.
- Hard skills are learning code and better ways to do things; soft skills are the author presenting a change and the reviewer giving feedback people actually want to hear.
- The codebase decides how fast the team moves six months from now. The reviewer learns code they didn't know, the author learns better ways to do things.
- The full mix: pairing for hard parts or new joiners; review before merge for anything touching money, security or schemas; "merge then review" for docs and small config changes.
- Review after merge suits small changes in high-trust teams with feature flags and fast rollback.
- Using review to teach newcomers (ask before telling, explain why, two or three key lessons per PR) is covered in the [mentoring post](/en/posts/mentoring-cho-senior-engineer).
::::

::::deep[Checklist: seven general items, six for backends, and the reading order]
| General | Add for backends |
| --- | --- |
| Functionality, design, readability, consistency, tests, documentation, **calling out good things** | Concurrency/transactions, failures and timeouts, security, performance, data compatibility, observability |

Reading order: the **PR description** (the goal) → the **tests** (the intended behaviour) → the **design-heavy files** (interfaces, entities, migrations) → the details.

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

:::pitfall[Reading only the diff misses bugs in the code that didn't change]{level=mid}
A diff doesn't show the places that **should have changed with it**: callers when a return value changes, every `switch` when an enum gains a value, a migration for a new column, the DTO and API docs for a changed entity. Open the IDE ("find usages") and check the call sites.
:::

- Reading in GitHub's file order pulls you into details before you understand the whole.
- The review tool has "find usages" too; use it when a change touches a public method or a shared type.
- What a reviewer looks at when judging readability: [Code that humans and AI can read: naming, functions and control flow](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).
::::

::::deep[The process: peer review, group review and a sample PR description]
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

- Approving the design doc first keeps the code review from turning into a design debate. Group review is for the people affected.
- Self-review catches most trivial issues: forgotten debug logs, stray files.
- Nobody should read code that doesn't compile.
- The same holds for code an AI agent wrote: the author verifies it before asking for review.
- Slow reviews push authors onto other work, force a context reload later, and encourage big PRs ("I'll be waiting anyway").
- The author's side: [Git and commit conventions](/en/posts/git).
::::

::::deep[PR size: figures from the right source, and how to split]
Small changes get reviewed faster and more carefully, and end up as better code; "Google: about 250 lines, keep it under 400" is misattributed.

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

- A refactoring PR is quick to review: reviewers only check "nothing changed"; it covers renames, moved files, extracted methods.
- Stacked PRs: each reviewed separately. Feature flags: turn on when complete. Separating refactoring: old tests still green.
- Generated changes cover reformatting the repo, generated code, library upgrades; call them out in the description.
- Full expand/contract: add the new column (expand), deploy code that writes both, backfill, switch reads to the new column, and only then drop the old one (contract).
- SmartBear also advises no more than 60 minutes per session; their page gives both 60 and 60–90 minutes.
::::

::::deep[Writing comments: attitude, examples and Conventional Comments]
Be polite, contribute, educate rather than criticise; label every comment.

| Principle | Example |
| --- | --- |
| On the **code**, not the **person** | "what happens if this gets `null`?", not "didn't you think about null?" |
| **Explain why** | Link the docs or an old bug |
| **Offer an alternative** | A code suggestion the author applies with one click |
| **Ask when unsure** | "my understanding is X, is that right?" |
| **Praise specifically** | So the author knows what to keep doing |

| Weak comment | Better comment |
| --- | --- |
| "This is wrong." | "TODO: this field isn't `final`, so `@RequiredArgsConstructor` leaves it out of the constructor, Spring never injects it, and the first request NPEs. Suggest adding `final`." |
| "Why not Optional?" | "OPTIONAL: returning `Optional<Booking>` forces callers to handle the missing case instead of forgetting a `null` check. Not required in this PR." |
| "Terrible name." | "NIT: `aDays` is a bit cryptic; would `availableNights` read better?" |
| (nothing about the good parts) | "PRAISE: the test that reproduces two parallel bookings is great, I'm going to reuse that approach." |

:::til[Conventional Comments: label, decoration and subject on one line]{level=mid}
Conventional Comments is a public convention for review comments in the form `label (decoration): subject`, e.g. `issue (blocking): field isn't final so it's never injected`, `suggestion (non-blocking): ...`, `nitpick: ...`, `question: ...`, `praise: ...`. The decoration separates "what kind of feedback" from "does it block the merge".

The four common labels map roughly: TODO → `issue (blocking)`, NIT → `nitpick`, OPTIONAL → `suggestion (non-blocking)`, FYI → `note`. Note that Conventional Comments also has a `todo` label, meaning "small, trivial, but necessary changes", narrower than this post's `TODO`. Either set works, as long as the whole team uses the same one and it's written in the contributing guide.
:::

:::pitfall[Unlabelled comments turn every suggestion into a merge condition]{level=mid}
Authors (especially new ones) fix matters of taste too, and PRs get held for extra rounds. When only non-blocking comments remain, approve with "LGTM, a few NITs up to you".
:::

- The link can be docs, an article, an old bug. Code suggestions are a GitHub/GitLab feature. Specific praise is not a courtesy.
- "Contribute" means offering a better way, not just pointing out what's wrong.
- Asking when unsure often surfaces information the reviewer didn't have.
- Without labels, reviewers can't tell whether an ignored comment was rejected or missed.
- The author replies to each comment: done, or why not.
::::

::::deep[Tooling: let machines say what machines can say]
Anything a machine can check goes in CI; block on checks that are fast and certain, warn on checks that need judgement.

| Kind (Spring Boot repo) | Tools |
| --- | --- |
| Formatting | Spotless (google-java-format, palantir-java-format) |
| Lint, static analysis | Checkstyle, Error Prone, SpotBugs, PMD; SonarQube for aggregation and a quality gate |
| Architecture | ArchUnit: dependency rules written as tests |
| Dependencies, secrets | Dependabot/Renovate, OWASP Dependency-Check, gitleaks |
| Tests, coverage | JaCoCo, diff coverage |
| Platform | `CODEOWNERS` to auto-assign reviewers; branch protection; a PR description template |

The second rule in section 4 keeps controllers off repositories (the section 4 code was not run for this post).

:::tradeoff[How much should machines block a merge]{level=senior}
| | Block a lot | Block little, warn a lot |
| --- | --- | --- |
| Gain | Nobody nags about trivia | Flexible |
| Cost | Slow or flaky checks make people hate CI; a hard coverage threshold (say 90%) breeds empty tests | Warnings that don't block get ignored |

Block build, tests, formatting, secrets; warn on code smells and diff coverage; fix flaky checks immediately.
:::

- Spotless runs in CI: nobody comments on whitespace again.
- Checkstyle: conventions. Error Prone: wrong-type comparisons, ignored return values. SpotBugs and PMD: nulls, unclosed resources, broken synchronisation.
- Dependabot or Renovate for upgrades; OWASP Dependency-Check or the platform's scanner for CVEs; gitleaks to stop committed secrets.
- Diff coverage (coverage on the changed lines) is more useful than one number for the whole repo.
- `CODEOWNERS` assigns reviewers by directory. Branch protection: no direct pushes, green CI, N approvals.
- Blocking a lot means formatting, lint, tests, minimum coverage, a quality gate. Flaky checks: fix them instead of rerunning until green.
- Once the team has picked an architecture (layered, hexagonal, clean), write its dependency rules as ArchUnit tests instead of relying on reviewers' eyes; sample rules for each style are in [Codebase architecture](/en/posts/kien-truc-layered-hexagonal-clean).
::::

::::deep[References]
Checked November 2026:

- [Google eng-practices: Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html): "100 lines is usually a reasonable size for a CL, and 1000 lines is usually too large, but it's up to the judgment of your reviewer."
- [Google eng-practices: Speed of code reviews](https://google.github.io/eng-practices/review/reviewer/speed.html): one business day is the maximum time to respond.
- [SmartBear: Best practices for peer code review](https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/): 200–400 lines at a time, defect density drops at rates faster than 500 lines per hour, no more than 60 minutes per session (the same page also mentions 60–90 minutes).
- [Conventional Comments](https://conventionalcomments.org/): labels `praise`, `nitpick`, `suggestion`, `issue`, `todo`, `question`, `thought`, `chore`, `note`; decorations `(blocking)`, `(non-blocking)`, `(if-minor)`.
::::

## 5. Working with AI

**Key idea:** let AI do the first read and the paperwork; the human reviewer still signs for what gets merged.

**Hand to AI:** summarise the diff by risk area, draft the PR description, propose how to split a big PR, suggest missing tests.

**Check when AI takes part in review:**

- [ ] Bot comments are labelled too; no bot comment blocks the merge until a person confirms it.
- [ ] An AI-drafted PR description matches the diff: every file it mentions is in the diff and vice versa.
- [ ] "No behaviour change" comes with evidence: characterization tests written first, not just "tests still green".
- [ ] A PR over ~400 meaningful lines has been asked to split, even if an agent wrote it.
- [ ] The AI summary doesn't replace opening the callers, `switch`es and migrations that should have changed.
- [ ] A rule the bot points out twice becomes a CI check or a line in `AGENTS.md`.

A risk-based checklist and machine gates for agent-opened PRs: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

**Sample prompt:**

```text
Read this PR's diff. Do not change code.
1. Summarise the changes by area: money, permissions, data, migrations, concurrency, public API, other.
2. List every behaviour change, including on errors and null input.
3. List places that probably had to change but are not in the diff (callers, switch, DTO, migration).
4. Give each comment one label TODO/NIT/OPTIONAL/FYI/QUESTION, with the consequence and a fix.
Never mark a matter of taste as TODO.
```

## 6. Exercises for the AI era

**Key idea:** train the reviewer's judgement: find the bug in code that looks right, pick a split, read the process numbers.

### Exercise 1: Review an endpoint an AI wrote

An agent opens a PR "Add an API to search orders by status, tested manually". Write labelled comments; each `TODO` has a consequence and a fix.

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

"Tested manually" with a few real statuses exposes none of the seven: that's why review reads behaviour on errors and under load, not just the happy path.
::::

### Exercise 2: Choose among the AI's proposals for splitting a 1,400-line PR

A "pay with e-wallet" PR contains: renaming the `payment` package to `billing` (600 lines, all imports), a migration adding a `wallet_transaction` table, a client for the wallet API, a callback-handling service, a new endpoint, and reformatting of some old files. The AI proposes: (A) keep one PR, ask two reviewers; (B) two PRs, "refactor" and "feature"; (C) six stacked PRs behind a feature flag. Pick one and justify it.

::::deep[Answer to Exercise 2: pick C, six stacked PRs]
(A) splits the readers, not the risk: 600 lines of imports still dilute the logic. (B) is better, but the "feature" PR still mixes migration, client and endpoint. Pick (C):

1. A package-rename PR: renames only, no behaviour change; reviewed as "CI green, diff is only imports".
2. A separate formatting PR (or turn on Spotless for the whole repo in its own PR).
3. A migration PR for the new table (unused yet, safe to deploy first).
4. The wallet client + adapter + tests against a fake server (WireMock).
5. The callback service + endpoint behind a disabled feature flag.
6. A PR enabling the flag for a small group.

PR (4) onwards point back to the parent issue. Each PR stays under roughly 300 meaningful changed lines and can be reviewed in one short sitting. (B) is reasonable when there's no feature flag and the migration already exists.
::::

### Exercise 3: Read the team's review numbers

Three months after adopting an agent: median time to first review 31 hours; median PR 870 lines; 58% of PRs over 500 lines approved in under 5 minutes; 40% of comments are about formatting and naming; one senior reviews 70% of PRs. Diagnose it and name three things to do this week.

::::deep[Answer to Exercise 3]
All three failures from section 2: big PRs and a long queue produce rubber-stamp approvals; people do the formatter's job; one person is the bottleneck.

1. Make the formatter and linter block merges in CI and agree that taste is a `NIT`: that removes most of the 40%.
2. Add `CODEOWNERS` by directory to share the load; the senior is required only on high-risk areas.
3. Agree a size convention (say, warn above 400 meaningful changed lines) for people and agents alike, write it in `AGENTS.md`; track time to first review against a target of under one business day.

A 5-minute approval of a 500-line PR is a signal, not a crime: ask the reviewer what they relied on.
::::

## Remember

- [ ] State the two goals of review and why it doesn't replace tests.
- [ ] Split the work: CI for hard rules, AI for the first pass, people for design, behaviour and risk.
- [ ] Cite the right source: Google 100 / 1,000 lines; SmartBear at Cisco 200–400 lines.
- [ ] Split PRs: separate refactoring, stacked PRs, feature flags, expand/contract.
- [ ] Every comment has a label, a consequence and a fix; only `TODO` blocks the merge.
- [ ] Require agent-written PRs to carry evidence of "no behaviour change" and to be small enough to read.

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
- "The AI reviewer does the first pass; a person still signs off on money, permissions and migrations."
