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

Not for everything. Prompts contain customer data, and many people can read the shared log. Sample 1–5% of requests, filter out personal data, and keep them in a separate store with access control.

```mermaid
flowchart TD
  A["LLM call"] -->|"metrics, traces"| O["Shared observability,<br/>no content"]
  A -->|"1–5% sample"| P["Filter PII"]
  P --> K["Separate restricted store,<br/>kept 14–30 days"]
  K -->|"gen_ai.response.id"| O
```

**3 points to say:**

1. Many people can read the shared logs.
2. Filter PII before writing.
3. Link samples to traces via the response id.

## 1. PII in prompts ends up in shared logs

A customer types: "Can you check my order, my ID number is…". That sentence goes into the prompt as it is. With content logging on, it also lands in the shared log, which developers and operations search every day.

Retention there was set for operational logs, with no regard for customer-data policy. Logging at DEBUG doesn't help, because once enabled the content ends up in the same place.

## 2. Spring AI and OpenTelemetry skip content by default

Spring AI sets `log-prompt` and `log-completion` to `false`. OpenTelemetry GenAI records no content unless you opt in. Leave it that way in production. Tokens, duration and model are still there in metrics and traces.

## 3. Keep PII-filtered samples in a separate store

The team's need is real, since token counts can't tell a right answer from a wrong one. It just belongs somewhere else:

- Take 1–5% of requests and filter PII before writing.
- Where it is enough, store the template variables and `prompt_version` without the full text.
- Attach `gen_ai.response.id` to get from a sample to its trace.
- Restrict who can read it and delete after 14–30 days.

It has weak spots: a PII filter still misses things, and the request you want may not be in the sample.

## Follow-up questions

- **What if you need to see one failing request?** Turn logging on for that user or request only, with a time limit and an audit entry.
- **What else are the samples good for?** Picking a golden set to score every prompt change.
- **Trap:** Logging everything now and scrubbing PII later. By the time the cleanup job runs, the raw data is in the log and in its backups.
