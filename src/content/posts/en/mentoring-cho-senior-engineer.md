---
title: "Mentoring as a senior engineer: onboarding, SBI feedback, delegation and behavioural questions"
description: "Mentoring at senior level means multiplying the team: onboarding new devs, pairing, code review as teaching, feedback with the SBI model, delegating with the right level of guidance, tech talks, docs that teach, handling disagreement, mentoring with AI tools around, and STAR sample answers to behavioural questions."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [mentoring, feedback, onboarding, delegation, behavioral-interview]
---

At senior level, your value is how much more the team gets done because of you, not only the code you write. This post collects the concrete parts of mentoring, with ready-to-use templates and sample answers to "tell me about a time you mentored someone".

:::summary
- Mentoring at senior level = **multiplying the team**: measured by what others can now do on their own.
- Onboarding: a working environment on day 1, **a first PR in production in week 1**, a buddy, a 30-60-90 plan.
- Feedback with **SBI**: Situation, Behavior (observable), Impact, then ask and agree on next steps.
- Delegate with guidance matched to each task; delegate the **problem**, not the solution.
- Review and pairing are the main teaching channels: ask before telling, let the junior hold the keyboard.
- Trap #1: doing it yourself because it's "faster", and becoming the bottleneck forever.

**Picture it:** a mentor is a swimming teacher: close enough to catch you, aiming for the day you swim alone.
:::

**At a glance:**

```mermaid
flowchart LR
  N[New dev] --> O["Onboarding: first PR in week 1"]
  O --> P[Pairing]
  P --> R[Review as teaching]
  R --> F[SBI feedback]
  F --> D["Delegation: less guidance over time"]
  D --> W[Owns an area]
  W --> T["Shares back: talks, docs"]
  T -->|mentors the next one| N
```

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

## 1. What mentoring means at senior level

**Key idea:** help people grow faster than they would alone, so the team doesn't depend on one person.

| Role | Does what |
| --- | --- |
| Mentor | Shares experience: "what would you do?" |
| Coach | Asks so the other person finds the answer |
| Sponsor | Uses influence to open opportunities |
| Manager | Performance, pay, assignments (senior ICs usually don't) |

Measure with signals: time to a newcomer's first PR, fewer repeated questions, juniors reviewing others' PRs, bus factor (modules at least two people understand).

::::deep[Switching between mentor and coach]
Examples: a mentor suggests how to split a large PR; a coach asks "How do you think we could test this case?"; a sponsor nominates a junior to present a design to the team.

This is part of a senior's job, not extra volunteering. Good seniors switch between mentor and coach as needed: in a production incident, tell directly; for work that isn't urgent, ask so the other person thinks it through. Measure with signals, not feelings.
::::

## 2. Onboarding a new dev

**Key idea:** in week one, **ship a small change to production**, so the newcomer goes through build, test, review, CI/CD, deploy, monitoring.

| When | What |
| --- | --- |
| Before day 1 | Access, laptop, accounts; a "good first issue" already picked |
| Days 1–2 | The service runs locally; read the C4 context and container diagrams |
| Week 1 | First PR (fix a log, add a test, change a small config); one pairing session; watch a deploy |
| Weeks 2–4 | A small task with some design (an endpoint with full tests); shadow on call |

:::pitfall[Onboarding by a week of reading docs]
A week of reading the wiki leaves little behind and doesn't expose broken setup; give newcomers real work immediately.
:::

::::deep[A 30-60-90 day plan template for a backend dev]
| Milestone | Goal | Signals it's done |
| --- | --- | --- |
| 30 days | Understand the main flows and process | 3–5 PRs shipped; runs and debugs the service locally; explains the booking flow from the diagram |
| 60 days | Builds small features independently | One feature from ticket to production with tests and metrics; has reviewed others' PRs |
| 90 days | Owns a small area | First person asked about one module; on call with a backup; has proposed an improvement |

A weekly 30-minute 1:1 in the first month, then every two weeks. Three standing questions: where did you get stuck this week? what about the team is confusing? what do you want to learn next?

Read docs as the current work requires. If local setup takes more than half a day, fix the setup docs, not just the newcomer's laptop. Let the newcomer fix the onboarding docs: they're the only person who sees them with fresh eyes.
::::

## 3. Pairing

**Key idea:** the fastest way to pass on tacit knowledge (shortcuts, debugging, reading logs); the learner holds the keyboard.

| Technique | How |
| --- | --- |
| Driver/navigator | The driver types, the navigator thinks ahead and watches for mistakes; swap every 25–30 minutes |
| Strong-style (Llewellyn Falco) | The senior navigates, the junior types: ideas reach the computer through someone else's hands |
| Think out loud | "I read the stack trace from the bottom up because…" teaches the reasoning, not just the result |

::::deep[Strong-style pairing and when to pair]
Pair for hard debugging, context-heavy code, a newcomer entering a module, a design to discuss; not for simple repetitive work.

Llewellyn Falco's original phrasing: "for an idea to go from your head into the computer, it must go through someone else's hands". That way the junior isn't just watching.
::::

## 4. Code review as teaching

**Key idea:** reviewing a newcomer's code is an asynchronous lesson: explain why, ask before telling, pick the few most important points ([effective code review](/en/posts/code-review-hieu-qua)).

| Practice | Example |
| --- | --- |
| Ask first | "What happens on this line if two requests arrive at once?" (race condition) |
| Prioritise | At most 2–3 points per PR; label the rest NIT or leave them to the linter |
| Praise specifically | "The test for the expired seat hold is great" |
| Large PRs, repeated issues | A 15-minute call, not an argument in comments ([handling disagreement in review](/en/posts/code-review-bat-dong-va-review-mau)) |

:::tradeoff[Rewrite the code for them or let the junior fix it]
Fixing it yourself merges faster but the junior learns nothing; letting them fix it costs another review round. Only fix it yourself (and explain) for security bugs or urgent incidents.
:::

::::deep[Explaining and linking sources in review]
Questions help them spot the issue themselves; specific praise teaches what to repeat. Explain why and link sources: point to docs or a post, not just "change it to X". Avoid thirty comments on one PR; how to write and label comments is in the effective code review post.
::::

## 5. Feedback with the SBI model

**Key idea:** SBI (Situation – Behavior – Impact, from the Center for Creative Leadership) separates facts from judgement.

> **S:** During Tuesday afternoon's deploy,
> **B:** you merged the migration PR while CI was red and before it had an approval,
> **I:** so staging was broken for two hours and QA had to stop testing.
> **Ask:** What pressure were you under at the time? **Agree:** how do we handle it next time?

| Do | Avoid |
| --- | --- |
| Observable behaviour: "merged while CI was red" | Character judgements: "you're careless" |
| Soon, within 1–2 days | Saving it for the end-of-cycle review |
| Private for criticism, public for praise | Criticising in front of the team |

:::til[SBI works for praise too]
"During yesterday's incident (S), you posted the timeline in the channel every 15 minutes (B), so nobody had to ask again and the PM could update the customer on time (I)." Praise with SBI too, specifically, instead of a generic "great job".
:::

## 6. Delegation and growing ownership

**Key idea:** pick the guidance level by the person's skill *for this particular task*, then reduce it; delegate the problem ("cut IPN timeouts"), not the solution ("add this index").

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

::::deep[Situational leadership and failing safely]
- This mirrors situational leadership (Hersey and Blanchard): the same person can be level 4 on REST APIs and level 1 on Kafka.
- Let people fail safely: on staging, behind a feature flag, or in a design on paper, not on customer data.
- Full phrasing: level 1 "Follow these steps and tell me when you're done"; level 2 "Research it and propose two options, we'll choose together"; level 4 "This area is yours, ask if you need anything".
- A senior who always does everything themselves is slowing the team down.
::::

## 7. Tech talks and knowledge sharing

**Key idea:** share small, regularly, tied to real work: 20 minutes on last week's incident beats an hour of theory.

A 20-minute outline: the problem → a real example from the team → at most 3 key ideas → what to do differently from Monday → Q&A. Invite juniors to present: teaching is the deepest way to learn.

::::deep[Formats and recording]
- Formats: 10-minute lightning talks, brown bags (lunch-time sessions), end-of-sprint demos, reading a postmortem together, reviewing an RFC together.
- The problem should say why listeners should care. When a junior presents, prepare with them once.
- Record it: slides and recordings in the wiki, linked from the onboarding docs.
::::

## 8. Writing docs that teach

**Key idea:** good docs answer the kind of question the reader has right now; the Diátaxis framework (Daniele Procida) splits them into four kinds.

| Kind | The reader needs | Example |
| --- | --- | --- |
| Tutorial | Learning by doing | Run the booking service locally |
| How-to | Getting a task done | Add a new payment gateway |
| Reference | Precise lookup | API spec, config table, error codes |
| Explanation | Understanding why | C4 diagrams, arc42, ADRs |

Don't mix all four into one long page; keep docs next to the code (docs-as-code) so newcomers fix what they find wrong.

::::deep[Full doc examples]
- A guided tutorial: "Run the booking service and book your first ticket locally".
- How-to: "How to add a new payment gateway".
::::

## 9. Handling disagreement

**Key idea:** on preference, defer to the person doing the work; on principle (correctness, security, operability), bring data, a small experiment or a third opinion, and once decided, commit together (disagree and commit).

| With | How |
| --- | --- |
| A junior | Ask for their reasoning first; if you're wrong, say so plainly |
| A peer | Both options on paper with shared criteria ([trade-off analysis](/en/posts/phan-tich-trade-off-nhu-senior)), or a spike to measure |
| After deciding | Record an ADR so you don't re-argue it in six months |

::::deep[When the junior is right, and winning by title]
Never win by title: "because I'm the senior" teaches juniors to stay quiet, not to think. Sometimes the junior is right; saying plainly that you were wrong is a lesson for them too.
::::

## 10. Mentoring with AI coding agents around

**Key idea:** AI produces code faster but can make newcomers learn slower by skipping the struggle; the mentor shifts from "how to write it" to "how to verify and explain it".

| Rule | How |
| --- | --- |
| Explain it | Explain every line even if AI wrote it: "if we delete this line, which test goes red?" |
| Fundamentals first | First time with transactions, concurrency: by hand once, then AI |
| Brief the AI | Clear requirements, project rules, tests as the referee |
| Review differently | Check the edges: timeouts, idempotency, nulls |

::::deep[AI code in review]
AI code often looks clean but is wrong at the edges (timeouts, idempotency, nulls); teach juniors to check exactly those spots. The explain-it rule applies to whoever sends the PR.
::::

## Exercises

### Exercise 1: Write SBI feedback

Situation: a dev two months into the job often sends 1,500-line PRs with no description and gets defensive when given feedback. Write SBI feedback and a plan to help them.

::::deep[Solution to exercise 1]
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
::::

### Exercise 2: Delegate one task to two different people

Task: "add a reconciliation job for stuck payment transactions". Person A: 3 years of experience, never worked on payments. Person B: a junior with 1 year, has built two scheduled jobs. Pick a level of guidance for each and write the delegation message.

::::deep[Solution to exercise 2]
The level doesn't follow years of experience: choose by skill with *this task*.

- **A (level 2, propose then approve):** strong technically but lacks payment domain knowledge. "Goal: no transaction stays PENDING for more than 30 minutes without anyone knowing. Constraints: respect the gateway's rate limit, never change a state that's already SUCCESS. Read [late IPNs and reconciliation](/en/posts/thanh-toan-ipn-muon-va-doi-soat), propose a one-page design within 2 days, we'll review it together and then you build it. If you touch refunds, call me."
- **B (level 2–3 for the job part, level 1 for the payment part):** knows scheduled jobs, not payments. Split it: B builds the job skeleton (schedule, a lock so only one instance runs, metrics) at level 3; the query API calls and state transitions are done with A or from a concrete checklist.

Both: a short check-in halfway through, and when done, the person presents the design for 10 minutes at the team's sharing session.
::::

## Remember

- [ ] Mentoring is part of a senior's job; measure it with signals (first PR, repeated questions, bus factor).
- [ ] Onboarding: a first PR in production in week 1.
- [ ] Pairing and review: ask before telling, the junior holds the keyboard, 2–3 points per PR.
- [ ] SBI feedback for both criticism and praise.
- [ ] Choose the guidance level per task; delegate problems, not solutions.
- [ ] Answer behavioural questions about mentoring with STAR and measurable results.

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

---

*Self-compiled notes from official documentation and hands-on practice.*
