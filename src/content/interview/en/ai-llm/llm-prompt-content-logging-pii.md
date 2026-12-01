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
---

## Short answer

**Don't turn on full logging.** Prompts and answers **contain customer data**, which is why libraries **don't record content by default**; instead, take a **1–5% PII-filtered sample** into a **separate, access-controlled store**.

```mermaid
flowchart TD
  A["LLM call"] -->|"metrics, traces"| O["Shared observability,<br/>no content"]
  A -->|"1–5% sample"| P["Filter PII"]
  P --> K["Separate restricted store,<br/>kept 14–30 days"]
  K -->|"gen_ai.response.id"| O
```

**3 points to say:**

1. Spring AI (`log-prompt`, `log-completion` = `false`) and OTel GenAI (`NO_CONTENT`) **record no content by default**.
2. **Shared logs** are wrong in three ways: **everyone can read them**, **retention ignores data policy**, **no PII filtering**.
3. The sample store: **filter PII before writing**, keep template variables + `prompt_version`, link to traces via **`gen_ai.response.id`**.

## 1. What are the library defaults?

| Library | Setting | Default |
|---|---|---|
| Spring AI chat | `spring.ai.chat.observations.log-prompt`, `log-completion` | `false` |
| Spring AI tools | `spring.ai.tools.observations.include-content` | `false` |
| Spring AI vector store | `spring.ai.vectorstore.observations.log-query-response` | `false` |
| OTel GenAI instrumentation | `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` | `NO_CONTENT` |

In the semantic conventions, `gen_ai.input.messages` and `gen_ai.output.messages` are **opt-in**, noted as possibly containing sensitive data.

## 2. Why not push it into the shared logs?

- **The whole team and every dashboard** can read logs.
- Log retention is usually **30–90 days**, not aligned with customer-data policy.
- **No PII scrubbing**: phone numbers, emails, card numbers sit there verbatim.

## 3. What does a separate sample store look like?

- An `llm_sample` table with **access control**, **PII scrubbed before writing**, **1–5%** sampling, short retention.
- Store **the template variables** and `prompt_version`; templates live in Git.
- 2% of 100,000 calls/day = **2,000 samples**, plenty for weekly quality reviews.

## Follow-up questions

- **An audit requires storing every answer?** Still a separate store, encrypted and access-controlled.
- **Debugging one specific case?** Enable it temporarily for one tenant or a consenting request, with an expiry.
- **Trap:** "Logging only in staging is safe." Staging often holds copies of real data.

::::deep[Why store variables instead of the assembled prompt]
An assembled prompt = template + variables; the template is identical across calls and already in Git under its `prompt_version`. Storing the variables (scrubbed question, RAG document ids, parameters) with `prompt_version` cuts storage many times over and lets you **reconstruct the prompt** for an investigation, or **replay** samples against a new prompt to compare, without keeping full-text copies of customer data.
::::
