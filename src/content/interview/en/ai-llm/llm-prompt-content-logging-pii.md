---
title: "The team wants to log every prompt and answer for debugging and quality scoring. Do you agree?"
level: senior
access: pro
order: 340
subtopic: cost-observability
tags: [observability, pii, content-capture, spring-ai]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-cost-spike-investigation, llm-as-judge-trust-and-calibration]
quiz:
  question: "The team wants to log every prompt and response to the shared log for debugging. What is the right approach?"
  options:
    - "Agree, since the shared log already has retention and access control"
    - "Agree, just log it at DEBUG level so nobody sees it"
    - "No: sample 1–5%, PII-scrubbed, into a separate store with access control"
    - "Log nothing at all and judge quality from token metrics only"
  answer: 2
  why: "Prompts contain customer data, which is why libraries disable content logging by default; a shared log is readable by everyone, has the wrong retention, and does not scrub PII. A separate sample store is still enough for debugging and quality review."
  wrong:
    - "Shared-log retention and access are set for operational logs: many people read them, and retention ignores customer-data policy."
    - "DEBUG is not access control: once enabled, the content sits in the same log for anyone who can read it."
    - "Tokens show cost, not whether a reply is right. Judging quality still needs content samples."
---

## Short answer

**Don't log everything.** Prompts and answers **contain customer data**, so libraries **disable content logging by default**. Instead sample **1–5%, PII-filtered**, into **a separate store with access control**.

```mermaid
flowchart TD
  A["LLM call"] -->|"metrics, traces"| O["Shared observability,<br/>no content"]
  A -->|"1–5% sample"| P["Filter PII"]
  P --> K["Separate restricted store,<br/>kept 14–30 days"]
  K -->|"gen_ai.response.id"| O
```

**3 points to say:**

1. Everyone can read the shared logs.
2. Filter PII before writing.
3. Link samples to traces via the response id.

## 1. What do libraries do by default?

Like a clinic: medical records aren't pinned to the public noticeboard; only authorized staff see them in a separate records room.

- Spring AI: `log-prompt`, `log-completion` default to `false`.
- OpenTelemetry GenAI: content isn't recorded by default.

## 2. Why not push it into the shared logs?

| Problem | Consequence |
|---|---|
| Everyone can read them | customer data exposed to people who don't need it |
| Log retention policy | personal data kept too long |
| No PII filtering | phone numbers and ID numbers sit in logs |

## 3. What does a separate sample store look like?

- Sample 1–5% of requests, filter PII before writing.
- Store template variables and `prompt_version`, not full text unless needed.
- Attach `gen_ai.response.id` to link with the trace when debugging.

## Follow-up questions

- **Debugging one specific incident?** Temporarily enable logging per user or request, time-limited and audited.
- **What else are the samples for?** Building a golden set for quality checks.
- **Trap:** "Log everything to the shared logs for easy debugging." It leaks customer data and breaks retention policy.
