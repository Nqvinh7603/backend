---
title: "Mentoring for senior engineers: teaching newcomers when AI writes their code"
description: "Senior-level mentoring multiplies the team, and when juniors learn alongside AI, a clean PR no longer proves understanding: onboarding, pairing, review as teaching, SBI feedback, delegating at the right level of guidance, docs that teach, handling disagreement, and the 'explain it' rule for AI-written code."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [mentoring, feedback, onboarding, delegation, behavioral-interview]
---

:::summary
```mermaid
flowchart LR
  N[New dev] --> O["First PR in week 1"]
  O --> P["Pairing, review as teaching"]
  P --> E["Can explain<br/>AI-written code"]
  E --> D["Delegate: less guidance over time"]
  D --> W[Owns an area]
  W -->|mentors the next person| N
```

- Senior-level mentoring **multiplies the team**: measured by what others can now do alone, not how many tickets you close.
- When AI writes the code, a clean PR no longer proves the author understood it; check with "explain it" and debugging.
- Onboarding: running on day 1, **a first PR in production in week 1**, a 30-60-90 plan.
- **SBI** feedback: Situation, observable Behavior, Impact, then ask their view and agree on next steps.
- Delegate the **problem**, not the solution, with guidance matched to each task; trap #1 is doing it yourself because it's "faster".

**Read on if:** you mentor juniors who use Copilot, Claude Code or Cursor every day, or your team depends on one person.
:::

::::sheet
### Mentoring at senior level
Mentoring is **multiplying the team**: measured by what others can now do alone, not by how many tickets you close. Seniors switch between mentor and coach.

| Role | Does |
| --- | --- |
| Mentor | Shares "here's what I'd do" |
| Coach | Asks so the other finds it |
| Sponsor | Uses influence to open doors |

### Onboarding a new developer
The week-one goal: **ship a small change to production**, because it walks the newcomer through build, review, CI/CD, deploy and monitoring.

```mermaid
flowchart TD
  A["Before day 1: access, laptop, good first issue"] --> B["Days 1–2: service runs locally"]
  B --> C["Week 1: first PR, one pairing session"]
  C --> D["Weeks 2–4: small designed task, shadow on-call"]
  D --> E["Newcomer fixes the onboarding docs"]
```

### Pairing and review to teach
Pairing passes on **tacit knowledge** fastest; review is an asynchronous lesson. Shared rules: the learner holds the keyboard, ask before telling.

- Strong-style: the senior navigates, the junior types.
- Think aloud: teach the reasoning, not just the result.
- At most 2–3 key learning points per PR.
- Praise specifically so they know what to repeat.

### Feedback with SBI
**SBI** separates facts from judgement: Situation (when), Behavior (observable action), Impact (effect), then ask their view and agree on next steps.

```text
S: During Tuesday afternoon's deploy,
B: you merged the migration PR with CI red,
I: so staging was broken for two hours.
Ask: What pressure were you under?
Say "merged with CI red", not "careless".
```

### Delegating by guidance level
Pick the level by the person's skill **at this particular task**, then step back over time. Delegate the **problem**, not the solution.

| Level | You say |
| --- | --- |
| Follow instructions | "Follow these steps" |
| Propose, then approve | "Propose two options" |
| Act, then report | "You decide, tell me before merging" |
| Own it | "This area is yours" |

### Remember
- Measure with signals: time to first PR, bus factor.
- Disagreements: yield on taste, bring data on principles.
- AI-written code must still be explainable line by line.
- Docs by Diátaxis: tutorial, how-to, reference, explanation.
### Interview points
- How do you onboard a new dev? → Runs on day 1, PR in production week 1.
- How do you give negative feedback? → Privately, early, with SBI, ask their view.
- How do you know mentoring works? → They do new things alone, fewer review rounds.
### Common mistakes
- Doing it yourself because it's "faster": you stay the bottleneck forever.
- Onboarding with a week of wiki reading, hiding broken setup steps.
- Winning arguments with "because I'm the senior", teaching juniors silence.
::::

## 1. The real problem

A junior three months in opens 6 tidy PRs a week with green tests, because an agent writes most of them. At 2 a.m. the payment IPN is retried and a customer's booking is confirmed twice. The junior is on call: 3 hours without being able to explain their own handler, until they call a senior.

## 2. Why mentoring has to change

**Key idea:** mentoring helps people grow faster than they would alone; working code used to signal learning, and now AI produces working code its author doesn't need to understand.

```mermaid
flowchart LR
  T["Task"] --> A{"Who does<br/>the struggle?"}
  A -->|the learner| L["Understands, can debug"]
  A -->|the AI| O["Has output,<br/>maybe no understanding"]
  O --> C["Check: explain,<br/>debug, fix when it breaks"]
```

Anthropic ran a randomised trial with 52 engineers (mostly junior) learning the async library Trio: the AI group averaged 50% on a comprehension quiz, the hand-coding group 67%, with the biggest gap on debugging questions; the AI group wasn't significantly faster. People who asked the AI conceptual questions or asked for explanations alongside code scored 65% or more; those who delegated the work wholesale scored under 40%.

| Signal | Before AI | With AI |
| --- | --- | --- |
| Clean PRs, green tests | fairly sure they understood | only proves the agent writes well |
| PRs per week | measures progress | rises while understanding may stall |
| Fewer repeated questions | they've learned | they may just ask the AI instead |
| Debugging incidents alone, explaining designs | they've learned | **still the best signal** |

It isn't unique to software: in 2013 the FAA urged pilots to switch off the autopilot and hand-fly in low-workload phases, because continuous automation doesn't keep manual skills sharp. The cure is the same: deliberate practice on the part the machine does for you.

## 3. Mental model

**Key idea:** pick the level of guidance by the person's skill **for this particular task**, then reduce it; the same goes for AI: fundamentals by hand first, solid skills handed to AI and checked.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Do it yourself (then explain) | security bugs, urgent incidents | work that recurs monthly: teaching once is cheaper |
| Pairing, the junior at the keyboard | hard debugging, a new module, a design to discuss | simple repetitive work |
| By hand first, no AI | first contact with transactions, concurrency, idempotency | solid skills: boilerplate, mapping, test data |
| AI writes, the learner explains | fundamentals in place, speed matters | the learner can't debug that part yet |
| Private SBI feedback | behaviour that needs to change | praise: give it in public |
| Delegate the problem, "own it" level | proven several times on this kind of work | completely new work, high risk |

## 4. In practice

**Key idea:** four weekly tools: a first PR in week 1, reviews that ask before telling, SBI feedback, and delegation that states the outcome, the constraints and when to ask.

```text
SBI feedback
S: During Tuesday afternoon's deploy,
B: you merged the migration PR while CI was red and before it had an approval,
I: so staging was broken for two hours and QA had to stop testing.
Ask: What pressure were you under at the time?  Agree: how do we handle it next time?

Delegation (level 2: propose, then approve)
Outcome: no transaction stays PENDING for more than 30 minutes without anyone knowing.
Constraints: respect the gateway's rate limit, never change a state that's already SUCCESS.
When to ask: if you touch refunds, call me.

Questions when reviewing AI-written code
"If we delete this line, which test goes red?"  "What if the IPN arrives twice?"
```

In review, at most 2–3 main learning points per PR; label the rest NIT or leave them to the linter; how to write comments is in [effective code review](/en/posts/code-review-hieu-qua). PRs written by an agent are checked as in [reviewing AI-written code](/en/posts/duyet-code-ai-viet).

::::deep[A senior's roles and how to measure mentoring]
Help people grow faster than they would alone, so the team doesn't depend on one person.

| Role | Does what |
| --- | --- |
| Mentor | Shares experience: "what would you do?" |
| Coach | Asks so the other person finds the answer |
| Sponsor | Uses influence to open opportunities |
| Manager | Performance, pay, assignments (senior ICs usually don't) |

Measure with signals: time to a newcomer's first PR, fewer repeated questions, juniors reviewing others' PRs, bus factor (modules at least two people understand).

Examples: a mentor suggests how to split a large PR; a coach asks "How do you think we could test this case?"; a sponsor nominates a junior to present a design to the team.

This is part of a senior's job, not extra volunteering. Good seniors switch between mentor and coach as needed: in a production incident, tell directly; for work that isn't urgent, ask so the other person thinks it through. Measure with signals, not feelings.

**Picture it:** a mentor is a swimming teacher: close enough to catch you, aiming for the day you swim alone.
::::

::::deep[Onboarding a new dev and a 30-60-90 day plan]
In week one, **ship a small change to production**, so the newcomer goes through build, test, review, CI/CD, deploy, monitoring.

| When | What |
| --- | --- |
| Before day 1 | Access, laptop, accounts; a "good first issue" already picked |
| Days 1–2 | The service runs locally; read the C4 context and container diagrams |
| Week 1 | First PR (fix a log, add a test, change a small config); one pairing session; watch a deploy |
| Weeks 2–4 | A small task with some design (an endpoint with full tests); shadow on call |

:::pitfall[Onboarding by a week of reading docs]
A week of reading the wiki leaves little behind and doesn't expose broken setup; give newcomers real work immediately.
:::

| Milestone | Goal | Signals it's done |
| --- | --- | --- |
| 30 days | Understand the main flows and process | 3–5 PRs shipped; runs and debugs the service locally; explains the booking flow from the diagram |
| 60 days | Builds small features independently | One feature from ticket to production with tests and metrics; has reviewed others' PRs |
| 90 days | Owns a small area | First person asked about one module; on call with a backup; has proposed an improvement |

A weekly 30-minute 1:1 in the first month, then every two weeks. Three standing questions: where did you get stuck this week? what about the team is confusing? what do you want to learn next?

Read docs as the current work requires. If local setup takes more than half a day, fix the setup docs, not just the newcomer's laptop. Let the newcomer fix the onboarding docs: they're the only person who sees them with fresh eyes.
::::

::::deep[Pairing: driver/navigator, strong-style and when to pair]
The fastest way to pass on tacit knowledge (shortcuts, debugging, reading logs); the learner holds the keyboard.

| Technique | How |
| --- | --- |
| Driver/navigator | The driver types, the navigator thinks ahead and watches for mistakes; swap every 25–30 minutes |
| Strong-style (Llewellyn Falco) | The senior navigates, the junior types: ideas reach the computer through someone else's hands |
| Think out loud | "I read the stack trace from the bottom up because…" teaches the reasoning, not just the result |

Pair for hard debugging, context-heavy code, a newcomer entering a module, a design to discuss; not for simple repetitive work.

Llewellyn Falco's original phrasing: "for an idea to go from your head into the computer, it must go through someone else's hands". That way the junior isn't just watching.
::::

::::deep[Code review as teaching]
Reviewing a newcomer's code is an asynchronous lesson: explain why, ask before telling, pick the few most important points.

| Practice | Example |
| --- | --- |
| Ask first | "What happens on this line if two requests arrive at once?" (race condition) |
| Prioritise | At most 2–3 points per PR; label the rest NIT or leave them to the linter |
| Praise specifically | "The test for the expired seat hold is great" |
| Large PRs, repeated issues | A 15-minute call, not an argument in comments ([handling disagreement in review](/en/posts/code-review-bat-dong-va-review-mau)) |

:::tradeoff[Rewrite the code for them or let the junior fix it]
Fixing it yourself merges faster but the junior learns nothing; letting them fix it costs another review round. Only fix it yourself (and explain) for security bugs or urgent incidents.
:::

Questions help them spot the issue themselves; specific praise teaches what to repeat. Explain why and link sources: point to docs or a post, not just "change it to X". Avoid thirty comments on one PR; how to write and label comments is in the effective code review post.
::::

::::deep[Feedback with the SBI model, for praise too]
SBI (Situation – Behavior – Impact, from the Center for Creative Leadership) separates facts from judgement.

| Do | Avoid |
| --- | --- |
| Observable behaviour: "merged while CI was red" | Character judgements: "you're careless" |
| Soon, within 1–2 days | Saving it for the end-of-cycle review |
| Private for criticism, public for praise | Criticising in front of the team |

:::til[SBI works for praise too]
"During yesterday's incident (S), you posted the timeline in the channel every 15 minutes (B), so nobody had to ask again and the PM could update the customer on time (I)." Praise with SBI too, specifically, instead of a generic "great job".
:::
::::

::::deep[Delegation and growing ownership: four levels of guidance]
Delegate the problem ("cut IPN timeouts"), not the solution ("add this index").

| Level | You say | Fits when |
| --- | --- | --- |
| 1. Follow instructions | "Follow these steps" | Completely new work, high risk |
| 2. Propose, then approve | "Propose two options, we'll choose together" | Has the basics, lacks experience |
| 3. Do, then inform | "You decide, tell me before you merge" | Has done similar work |
| 4. Own it | "This area is yours" | Proven over several rounds |

When delegating, state the **outcome**, the **constraints** (deadline, don't change table X's schema) and **when to ask** ("if you touch the payment code, call me").

:::pitfall[Doing it yourself because it's faster]
A task takes 1 hour to do and 3 hours to teach; if it recurs every month, teaching is cheaper after a few rounds and you're freed for harder work.
:::

- This mirrors situational leadership (Hersey and Blanchard): the same person can be level 4 on REST APIs and level 1 on Kafka.
- Let people fail safely: on staging, behind a feature flag, or in a design on paper, not on customer data.
- Full phrasing: level 1 "Follow these steps and tell me when you're done"; level 2 "Research it and propose two options, we'll choose together"; level 4 "This area is yours, ask if you need anything".
- A senior who always does everything themselves is slowing the team down.
::::

::::deep[Tech talks, docs that teach, and handling disagreement]
**Tech talks:** share small, regularly, tied to real work: 20 minutes on last week's incident beats an hour of theory. A 20-minute outline: the problem → a real example from the team → at most 3 key ideas → what to do differently from Monday → Q&A. Invite juniors to present: teaching is the deepest way to learn.

- Formats: 10-minute lightning talks, brown bags (lunch-time sessions), end-of-sprint demos, reading a postmortem together, reviewing an RFC together.
- The problem should say why listeners should care. When a junior presents, prepare with them once.
- Record it: slides and recordings in the wiki, linked from the onboarding docs.

**Docs:** good docs answer the kind of question the reader has right now; the Diátaxis framework (Daniele Procida) splits them into four kinds.

| Kind | The reader needs | Example |
| --- | --- | --- |
| Tutorial | Learning by doing | Run the booking service locally |
| How-to | Getting a task done | Add a new payment gateway |
| Reference | Precise lookup | API spec, config table, error codes |
| Explanation | Understanding why | C4 diagrams, arc42, ADRs |

Don't mix all four into one long page; keep docs next to the code (docs-as-code) so newcomers fix what they find wrong. A guided tutorial: "Run the booking service and book your first ticket locally". How-to: "How to add a new payment gateway".

**Disagreement:** on preference, defer to the person doing the work; on principle (correctness, security, operability), bring data, a small experiment or a third opinion, and once decided, commit together (disagree and commit).

| With | How |
| --- | --- |
| A junior | Ask for their reasoning first; if you're wrong, say so plainly |
| A peer | Both options on paper with shared criteria ([trade-off analysis](/en/posts/phan-tich-trade-off-nhu-senior)), or a spike to measure |
| After deciding | Record an ADR so you don't re-argue it in six months |

Never win by title: "because I'm the senior" teaches juniors to stay quiet, not to think. Sometimes the junior is right; saying plainly that you were wrong is a lesson for them too.
::::

::::deep[Mentoring with AI coding agents: rules and evidence]
AI produces code faster but can make newcomers learn slower by skipping the struggle; the mentor shifts from "how to write it" to "how to verify and explain it".

| Rule | How |
| --- | --- |
| Explain it | Explain every line even if AI wrote it: "if we delete this line, which test goes red?" |
| Fundamentals first | First time with transactions, concurrency: by hand once, then AI |
| Brief the AI | Clear requirements, project rules, tests as the referee |
| Review differently | Check the edges: timeouts, idempotency, nulls |

AI code often looks clean but is wrong at the edges (timeouts, idempotency, nulls); teach juniors to check exactly those spots. The explain-it rule applies to whoever sends the PR.

Anthropic's study (published 29 January 2026, arXiv 2601.20245): 52 engineers, mostly junior, learning the Trio library. The AI group scored 50%, the hand-coding group 67% on the comprehension quiz; the time difference (about 2 minutes) wasn't statistically significant. Six patterns of AI use were identified: conceptual questions, asking for explanations with the code, and generating code then working to understand it scored 65% or more; full delegation, gradually relying on AI, and repeated AI debugging scored under 40%. Limits: it measures learning a new library in about an hour, not programming ability in general.
::::

::::deep[Hands-on: write SBI feedback and delegate one task to two people]
**Exercise 1:** a dev two months into the job often sends 1,500-line PRs with no description and gets defensive when given feedback. Write SBI feedback and a plan to help them.

Meet privately, in the same week as the latest PR:

> **S:** In last week's PR adding the refund flow,
> **B:** there were 1,500 lines mixing a refactor with the feature, and the description was empty,
> **I:** so Lan and I needed two afternoons to review it, and a bug in the refund part nearly slipped through because it was buried in the refactor.
> **Ask:** What makes splitting it up hard for you?

You may hear a reason: fear that a half-finished PR gets criticised, or not knowing how to split. Plan:

1. Pair once to split the next PR into 3 (refactor, schema, feature) and use a feature flag.
2. Share a PR description template (why, what changed, how it was tested, risks).
3. Review after two weeks: average PR size and review time.
4. On the defensiveness: make it a separate SBI conversation if it keeps happening, and check your own comments: are they labelled, do they explain why?

**Exercise 2:** the task "add a reconciliation job for stuck payment transactions". Person A: 3 years of experience, never worked on payments. Person B: a junior with 1 year, has built two scheduled jobs. Pick a level of guidance for each and write the delegation message.

The level doesn't follow years of experience: choose by skill with *this task*.

- **A (level 2, propose then approve):** strong technically but lacks payment domain knowledge. "Goal: no transaction stays PENDING for more than 30 minutes without anyone knowing. Constraints: respect the gateway's rate limit, never change a state that's already SUCCESS. Read [late IPNs and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat), propose a one-page design within 2 days, we'll review it together and then you build it. If you touch refunds, call me."
- **B (level 2–3 for the job part, level 1 for the payment part):** knows scheduled jobs, not payments. Split it: B builds the job skeleton (schedule, a lock so only one instance runs, metrics) at level 3; the query API calls and state transitions are done with A or from a concrete checklist.

Both: a short check-in halfway through, and when done, the person presents the design for 10 minutes at the team's sharing session.
::::

::::deep[References]
Checked November 2026:

- [Anthropic: How AI assistance impacts the formation of coding skills](https://www.anthropic.com/research/AI-assistance-coding-skills) and the full paper [arXiv 2601.20245](https://arxiv.org/abs/2601.20245): 52 participants, Trio, 50% vs 67%, the biggest gap on debugging, AI-use patterns scoring ≥ 65% and < 40%.
- [FAA SAFO 13002 Manual Flight Operations](https://www.faa.gov/sites/faa.gov/files/other_visit/aviation_industry/airline_operators/airline_safety/SAFO13002.pdf) (4 January 2013): encourages hand-flying in low-workload phases.
- [Diátaxis](https://diataxis.fr/): four kinds of docs: tutorial, how-to, reference, explanation.
::::

## 5. Working with AI

**Key idea:** let AI take the repetitive parts of mentoring; the part you keep is checking that the learner **understands**, not just that they **have output**.

**Hand to the AI:** drafting onboarding docs from the README and runbooks, turning an old incident into a debugging drill, playing an "ask-only tutor" for the junior, summarising recurring review comments into a team checklist.

**Check when a mentee submits a PR with AI-written code:**

- [ ] They can explain every line and answer "if we delete this line, which test goes red?".
- [ ] There are tests for the edges: timeouts, duplicate calls (idempotency), nulls, bad data.
- [ ] They've done the newly learned fundamentals (transactions, concurrency) by hand at least once.
- [ ] The PR description says why this approach was chosen, not just pasted AI text.
- [ ] The PR is small enough for them to review it fully before asking others.
- [ ] At least once a month they debug a real bug without handing it to the AI.

**Sample prompt (for the junior to use while learning):**

```text
I'm learning how to write an idempotent IPN handler in Spring Boot. Don't write code for me.
Ask me one question at a time so I design it myself: what data to store, what happens when
the IPN arrives twice, what happens when the DB fails midway. When I'm wrong, hint at the
direction without giving the answer. At the end, give me 3 check questions and grade my answers.
```

## 6. Exercises for the AI era

**Key idea:** practise the mentor's judgement: reading PRs, choosing a policy, reading the team's signals.

### Exercise 1: Review a PR the junior and an agent wrote together

PR description: "Add IPN handler, written by the agent, tests green." The main code:

```java
@Transactional
public void onIpn(IpnRequest req) {
    verifySignature(req);
    Payment p = payments.findByTxnRef(req.txnRef()).orElseThrow();
    p.markPaid(req.amount());
    bookings.confirm(p.bookingId());
}
```

Find the bug, write a review comment that teaches by asking, and name the test that proves it.

::::deep[Solution to Exercise 1]
**The bug:** it isn't idempotent. The gateway retries the IPN when it doesn't get the right response, so the second call runs `markPaid` and `confirm` again; that's exactly the incident in section 1. Also, `req.amount()` is never compared with the `Payment`'s amount.

**A teaching comment (one main point):** "If the gateway sends this IPN twice, 5 seconds apart, how many times does `bookings.confirm` run? Try writing a test that calls `onIpn` twice with the same `txnRef`." Then: "What should we do if the IPN amount differs from the amount we stored?"

**Tests:** call `onIpn` twice with the same `txnRef`, expect `confirm` exactly once and an "already processed" response the second time; a test that rejects a mismatched amount. Fix: check the current state before transitioning (only `PENDING` moves to `PAID`), or a unique constraint on the IPN processing record.

**The mentoring part:** book 30 minutes for the junior to explain the IPN flow on paper before fixing it; this is a fundamental, so this time they write the fix themselves.
::::

### Exercise 2: Choose an AI policy for newcomers

The team is about to take on 3 graduates. Two proposals: (A) ban AI coding tools for the first 3 months; (B) allow them from day one, with three rules: explain every line, do fundamentals by hand the first time, one AI-free debugging session a week. Choose, explain, and say what would change the choice.

::::deep[Solution to Exercise 2]
Choose (B). A ban is hard to enforce and teaches newcomers a workflow different from how the team actually works; the issue isn't the tool but **who does the struggle**. The data in section 2 shows how it's used decides the outcome: conceptual questions and asking for explanations preserve learning, full delegation doesn't.

What would change it: if after a month the understanding signals (debugging alone, explaining designs) don't rise while PR counts do, tighten it for fundamentals only: by hand, AI only for conceptual questions. If graduates work in a high-risk area (payments, customer data), use guidance level 1 regardless of AI.
::::

### Exercise 3: Read a mentee's signals

After 8 weeks: 31 merged PRs (team average 12), review rounds per PR up from 1.5 to 3, two on-call escalations, and in recent 1:1s they say "I'm fine". Diagnose and plan the next 2 weeks.

::::deep[Solution to Exercise 3]
**Diagnosis:** high output, low understanding. 31 PRs against 12 suggests the agent writes most of it; more review rounds and on-call escalations show they can't fix or debug what they send. "I'm fine" signals a lack of safety to ask, not that things are fine.

**2 weeks:** a private SBI conversation about the numbers, not character ("on call in weeks 6 and 7 you had to call someone, and PRs needed 3 rounds"), then ask where they feel stuck. Two strong-style pairing sessions on those very incidents, with them at the keyboard. Upcoming PRs must answer 3 questions: why this approach, which test proves it, which log to read if it breaks. Measure again after 2 weeks with review rounds and one on-call shadow shift.
::::

## Remember

- [ ] Mentoring is part of a senior's job; measure it with signals (first PR, repeated questions, bus factor).
- [ ] Onboarding: a first PR in production in week 1.
- [ ] Pairing and review: ask before telling, the junior at the keyboard, 2–3 points per PR.
- [ ] SBI feedback for both criticism and praise.
- [ ] Choose the guidance level per task; delegate the problem, not the solution.
- [ ] AI-written code: the sender must be able to explain it; fundamentals by hand first; the best signal is debugging alone.
- [ ] Answer behavioural mentoring questions with STAR and a measurable result.

## Useful phrases for interviews

- "As a senior, I try to be a force multiplier rather than the hero."
- "Our onboarding goal is a production PR in the first week."
- "In pairing sessions, the junior drives and I navigate."
- "I keep feedback specific and actionable, using the SBI model."
- "I delegate the problem, not the solution."
- "The level of guidance depends on the task, not on years of experience."
- "On preferences I defer to the author; on correctness I bring a failing test."
- "I disagreed, but once we decided, I committed fully."
- "Whoever sends the PR has to be able to explain every line, even if AI wrote it."
- "Pairing raised our bus factor on the payment module from one to three."
