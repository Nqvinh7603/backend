---
title: "The team wants to log every prompt and answer for debugging and quality scoring. Do you agree?"
level: senior
access: pro
order: 340
subtopic: cost-observability
tags: [observability, pii, content-capture, spring-ai]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-cost-spike-investigation, llm-as-judge-trust-and-calibration]
---

## Short answer

**Don't turn it on for everything.** Prompt and response content **contains customer data**; Spring AI and the OpenTelemetry instrumentations **disable content capture by default** for exactly this reason. Propose instead an advisor that writes **a 1–5% PII-scrubbed sample** to **a separate, access-controlled store** with **14–30 days** retention, linked to traces via `gen_ai.response.id` and `prompt_version`.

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

## Summary

- Don't log all content; the library defaults already turn it off.
- Shared logs: everyone reads them, wrong retention, no PII scrubbing.
- A separate store: sampled, scrubbed, access-controlled, short retention.
- Link samples to traces via `gen_ai.response.id`.

## Follow-up questions

- **An audit requires storing every answer?** Still a separate store, encrypted and access-controlled.
- **Debugging one specific case?** Enable it temporarily for one tenant or a consenting request, with an expiry.
- **Trap:** "Logging only in staging is safe." Staging often holds copies of real data.

::::deep[Why store variables instead of the assembled prompt]
An assembled prompt = template + variables; the template is identical across calls and already in Git under its `prompt_version`. Storing the variables (scrubbed question, RAG document ids, parameters) with `prompt_version` cuts storage many times over and lets you **reconstruct the prompt** for an investigation, or **replay** samples against a new prompt to compare, without keeping full-text copies of customer data.
::::
