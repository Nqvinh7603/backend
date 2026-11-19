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

At senior level, your value isn't only the code you write but how much more the team gets done because of you. This post collects the concrete parts of mentoring: onboarding, pairing, review, feedback, delegation and knowledge sharing, with ready-to-use templates and sample answers to "tell me about a time you mentored someone".

:::summary
- Mentoring at senior level = **multiplying the team**: measured by what others can now do on their own, not by how many tickets you close.
- Good onboarding: a working environment on day 1, **a first PR in production in week 1**, a buddy and a 30-60-90 plan.
- Feedback with **SBI**: Situation (when), Behavior (what they did, observable), Impact (what it caused), then ask and agree on next steps.
- Delegate with the right level of guidance: newcomers need concrete steps, experienced people only goals and constraints. Delegate the **problem**, not the solution.
- Review and pairing are the main teaching channels: ask before telling, explain why, let the junior hold the keyboard.
- Trap #1: doing it yourself because it's "faster". Faster today, but you become the bottleneck forever.

**Picture it:** a mentor is a swimming teacher: close enough to catch you, but the goal is the day you swim without them at the pool.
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

**Key idea:** mentoring helps people grow faster than they would alone, so the team doesn't depend on one person. Seniors are expected to do it as part of the job, not as extra volunteering.

| Role | Does what | Example |
| --- | --- | --- |
| Mentor | Shares experience, answers "what would you do?" | Suggests how to split a large PR |
| Coach | Asks so the other person finds the answer | "How do you think we could test this case?" |
| Sponsor | Uses their influence to open opportunities | Nominates a junior to present a design to the team |
| Manager | Performance, pay, formal assignments | Senior ICs usually don't do this part |

Good seniors switch between mentor and coach as needed: in a production incident, tell directly; for work that isn't urgent, ask so the other person thinks it through.

Measure with signals, not feelings: time to a newcomer's first PR, fewer repeated questions, juniors reviewing others' PRs, the number of modules at least two people understand (bus factor).

## 2. Onboarding a new dev

**Key idea:** the first-week goal is to **ship a small change to production**, because it forces the newcomer through the whole process: build, test, review, CI/CD, deploy, monitoring.

- **Before day 1:** access, laptop, accounts; a "good first issue" already picked.
- **Days 1–2:** the service runs locally (if it takes more than half a day, fix the setup docs, not just the newcomer's laptop); read the C4 context and container diagrams.
- **Week 1:** first PR (fix a log, add a test, change a small config); one pairing session; watch a deploy.
- **Weeks 2–4:** a small task with some design (a new endpoint with full tests); shadow someone on call.
- **The newcomer fixes the onboarding docs:** they're the only person who sees them with fresh eyes.

::::deep[A 30-60-90 day plan template for a backend dev]
| Milestone | Goal | Signals it's done |
| --- | --- | --- |
| 30 days | Understand the main flows and process | 3–5 PRs shipped; runs and debugs the service locally; explains the booking flow from the diagram |
| 60 days | Builds small features independently | One feature from ticket to production with tests and metrics; has reviewed others' PRs |
| 90 days | Owns a small area | First person asked about one module; on call with a backup; has proposed an improvement |

A weekly 30-minute 1:1 in the first month, then every two weeks. Three standing questions: where did you get stuck this week? what about the team is confusing? what do you want to learn next?
::::

:::pitfall[Onboarding by a week of reading docs]
A week of reading the wiki leaves little behind and doesn't expose broken setup steps. Give newcomers real work immediately and let them read docs as that work requires.
:::

## 3. Pairing

**Key idea:** pairing is the fastest way to pass on tacit knowledge (shortcuts, how to debug, how to read logs). The key rule: the learner holds the keyboard.

- **Driver/navigator:** the driver types, the navigator thinks ahead and watches for mistakes; swap every 25–30 minutes.
- **Strong-style** (Llewellyn Falco): "for an idea to go from your head into the computer, it must go through someone else's hands". The senior navigates, the junior types, so the junior isn't just watching.
- **When to pair:** hard debugging, context-heavy code, a newcomer entering a module, a design to discuss. Not needed for simple repetitive work.
- **Think out loud:** "I read the stack trace from the bottom up because…" teaches the reasoning, not just the result.

## 4. Code review as teaching

**Key idea:** reviewing a newcomer's code is an asynchronous lesson: explain why, ask before telling, and pick the few most important points instead of thirty comments. How to write and label comments is in [effective code review](/en/posts/code-review-hieu-qua).

- **Ask:** "What happens on this line if two requests arrive at once?" helps them spot the race condition themselves.
- **Explain why and link sources:** point to docs or a post, not just "change it to X".
- **Prioritise:** at most 2–3 main learning points per PR; label the rest NIT or leave them to the linter.
- **Praise specifically:** "the test for the expired seat hold is great" teaches what to repeat.
- **Large PRs or repeated issues:** switch to a 15-minute call instead of arguing in comments (see [handling disagreement in review](/en/posts/code-review-bat-dong-va-review-mau)).

:::tradeoff[Rewrite the code for them or let the junior fix it]
Pushing a fix commit yourself merges the PR faster, but the junior learns nothing and repeats it next time. Letting them fix it costs another review round. For security bugs or urgent incidents, fix it and explain; otherwise, let them fix it.
:::

## 5. Feedback with the SBI model

**Key idea:** SBI (Situation – Behavior – Impact, from the Center for Creative Leadership) separates facts from judgement: say when, what they specifically did and its effect, then ask for their view.

Template:

> **S:** During Tuesday afternoon's deploy,
> **B:** you merged the migration PR while CI was red and before it had an approval,
> **I:** so staging was broken for two hours and QA had to stop testing.
> **Ask:** What pressure were you under at the time? **Agree:** how do we handle it next time?

| Do | Avoid |
| --- | --- |
| Observable behaviour: "merged while CI was red" | Character judgements: "you're careless" |
| Soon, within 1–2 days | Saving it for the end-of-cycle review |
| Private for criticism, public for praise | Criticising in front of the team |
| Praise with SBI too, specifically | A generic "great job" |

:::til[SBI works for praise too]
"During yesterday's incident (S), you posted the timeline in the channel every 15 minutes (B), so nobody had to ask again and the PM could update the customer on time (I)." Specific praise tells the person exactly which behaviour to repeat.
:::

## 6. Delegation and growing ownership

**Key idea:** pick the level of guidance by the person's skill *for this particular task*, then reduce it over time. Delegate the problem ("cut IPN timeouts"), not the solution ("add this index").

| Level | You say | Fits when |
| --- | --- | --- |
| 1. Follow instructions | "Follow these steps and tell me when you're done" | Completely new work, high risk |
| 2. Propose, then approve | "Research it and propose two options, we'll choose together" | Has the basics, lacks experience |
| 3. Do, then inform | "You decide, tell me before you merge" | Has done similar work |
| 4. Own it | "This area is yours, ask if you need anything" | Proven over several rounds |

This mirrors situational leadership (Hersey and Blanchard): the same person can be level 4 on REST APIs and level 1 on Kafka. When delegating, state three things: the **outcome**, the **constraints** (deadline, don't change table X's schema) and **when to ask** ("if you touch the payment code, call me").

Let people fail safely: on staging, behind a feature flag, or in a design on paper, not on customer data.

:::pitfall[Doing it yourself because it's faster]
A task takes you 1 hour to do and 3 hours to teach. If it recurs every month, teaching is cheaper after a few rounds, and you're freed for harder work. A senior who always does everything themselves is slowing the team down.
:::

## 7. Tech talks and knowledge sharing

**Key idea:** knowledge sharing should be small, regular and tied to the team's real work. A 20-minute session on last week's incident beats an hour-long lecture on theory.

- **Formats:** 10-minute lightning talks, brown bags (lunch-time sessions), end-of-sprint demos, reading a postmortem together, reviewing an RFC together.
- **A 20-minute outline:** the problem (why listeners should care) → a real example from the team → key ideas (at most 3) → what to do differently from Monday → Q&A.
- **Invite juniors to present:** prepare with them once; teaching is the deepest way to learn.
- **Record it:** slides and recordings in the wiki, linked from the onboarding docs.

## 8. Writing docs that teach

**Key idea:** good docs answer the kind of question the reader has right now. The Diátaxis framework (Daniele Procida) splits docs into four kinds: tutorial (learning), how-to (doing a task), reference (looking up), explanation (understanding why).

| Kind | The reader needs | Backend example |
| --- | --- | --- |
| Tutorial | Learning by doing, guided | "Run the booking service and book your first ticket locally" |
| How-to | Getting a specific task done | "How to add a new payment gateway" |
| Reference | Precise lookup | API spec, config table, error codes |
| Explanation | Understanding why | [C4 diagrams and arc42](/en/posts/tai-lieu-kien-truc-c4-arc42-adr), [ADRs](/en/posts/adr-va-quality-requirement) |

The common mistake is mixing all four into one long page. Split them, keep them next to the code (docs-as-code), and let newcomers fix what they find wrong.

## 9. Handling disagreement

**Key idea:** separate preference from principle. On preference, defer to the person doing the work; on principle (correctness, security, operability), bring data, a small experiment or a third opinion, and once decided, commit together (disagree and commit).

- **With a junior:** ask for their reasoning first. Sometimes they're right; if you're wrong, say so plainly, which is a lesson for them too.
- **With a peer:** write down both options with shared evaluation criteria (see [trade-off analysis](/en/posts/phan-tich-trade-off-nhu-senior)), or run a spike to measure.
- **Record the decision** in an ADR so you don't re-argue it in six months.
- **Never win by title:** "because I'm the senior" teaches juniors to stay quiet, not to think.

## 10. Mentoring with AI coding agents around

**Key idea:** AI produces code faster but can make newcomers learn slower, because they skip the struggle that builds understanding. The mentor's role shifts from "how to write it" to "how to verify and explain it".

- **The explain-it rule:** whoever sends the PR must explain every line, even if AI wrote it. Ask "if we delete this line, which test goes red?".
- **Fundamentals first:** for first-time topics (transactions, concurrency), do it by hand once, then use AI to go faster.
- **Teach how to brief AI:** clear requirements, project rules, tests as the referee (see [working with AI coding agents](/en/posts/lam-viec-voi-ai-coding-agent-cho-backend)).
- **Review differently:** AI code often looks clean but is wrong at the edges (timeouts, idempotency, nulls). Teach juniors to check exactly those spots.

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

- Explain why mentoring is part of a senior's job and which signals measure it.
- Draw up an onboarding plan with a first PR in week 1.
- Write SBI feedback for both criticism and praise.
- Choose the guidance level per person per task, and delegate problems instead of solutions.
- Answer behavioural questions about mentoring with STAR and measurable results.

## Interview questions

The behavioural answers below are **samples**: replace them with your own stories, keeping the STAR structure (Situation, Task, Action, Result) and measurable results.

### Mid

:::interview[How do you onboard a new developer to the team?]{level=mid}
**A working environment on day one, a small PR in production in week one, a buddy, and a 30-60-90 day plan with clear signals.**

The first PR forces the newcomer through build, review, CI/CD and deploy, exposing every wrong doc along the way. I hold weekly 1:1s in the first month and ask the newcomer to fix the onboarding docs.
:::

:::interview[How do you give negative feedback to a colleague?]{level=mid}
**Privately, soon, with SBI: the situation, the observable behaviour, the impact, then I ask for their view and agree on next steps.**

I talk about behaviour ("merged while CI was red"), not character ("careless"). Then I schedule a check-in a week or two later to see the change.
:::

### Senior

:::interview[Tell me about a time you mentored someone and helped them grow.]{level=senior}
**Sample answer: a junior took weeks for every feature; after three months of pairing and staged delegation, they built a feature from design to production on their own.**

- **S:** the team had a junior with 8 months' experience whose PRs usually went through 3–4 review rounds; small features took 2–3 weeks.
- **T:** I was asked to help them work independently within a quarter.
- **A:** I looked for the cause first: they didn't know how to split work and were afraid to ask. I paired twice a week with them driving; delegated at "propose, then approve" and moved down to "do, then inform"; reviewed with at most 3 learning points per PR; ran weekly 1:1s with SBI feedback.
- **R:** after three months, the average was about 1 review round; they led the payment reconciliation feature and presented its design to the team. I learned to ask "where are you stuck?" before offering a solution.
:::

:::interview[Tell me about a time mentoring didn't work. What did you do?]{level=senior}
**Sample answer: I realised my approach didn't fit that person, changed it, and when it still didn't work, I was transparent with the manager.**

- **S:** a new dev kept missing deadlines even though I paired with them a lot.
- **T:** find out why and decide the next step.
- **A:** through 1:1s I learned they needed time to read on their own first, and constant pairing stressed them. I switched to tasks with pre-reading material and short check-ins. I also briefed the manager with concrete data, without judgement.
- **R:** speed improved on pure backend work; infrastructure work stayed slow, so the team moved them to a better-fitting area. Lesson: ask how someone learns before choosing how to mentor them.
:::

:::interview[How do you handle a design disagreement with a junior?]{level=senior}
**I ask for their reasoning first, separate preference from principle, and if it's preference, let them do it their way.**

If it touches a principle (correctness, security, operability), I show a concrete failure scenario or write a test together to prove it, instead of using my title. Important decisions go into an ADR.
:::

:::interview[A junior sends an AI-written PR they can't explain. What do you do?]{level=senior}
**I don't merge it, and I turn it into a lesson: ask them to explain each part, run the tests together, and agree on the rule "only send a PR you can explain line by line".**

I don't ban AI, because it's a real tool of the trade. I teach them to use it after understanding the basics, to write tests first so the AI isn't grading its own work, and to check where AI often goes wrong: timeouts, idempotency, transactions.
:::

:::interview[How do you know your mentoring is working?]{level=senior}
**I look at signals in the mentee and the team: new things they can do on their own, fewer review rounds, them starting to review and help others, and a higher bus factor across modules.**

I also ask directly in 1:1s what helped and what didn't, and adjust. The end goal is that the team no longer needs me for things only I used to be able to do.
:::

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
