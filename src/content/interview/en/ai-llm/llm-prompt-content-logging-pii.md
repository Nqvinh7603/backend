---
title: "The team wants to log every prompt and answer for debugging and quality scoring. Do you agree?"
level: senior
access: pro
order: 280
tags: [observability, pii, content-capture, spring-ai]
posts: [observability-cho-llm-call]
related: [llm-call-what-to-measure, llm-cost-spike-investigation, llm-as-judge-trust-and-calibration]
---

## Short answer

Not for everything. Prompt and answer content contains customer data; Spring AI and the OpenTelemetry instrumentations turn content capture off by default for this reason. I propose an advisor that writes a 1-5% PII-redacted sample to a dedicated, access-controlled store with 14-30 days of retention, joined to traces through `gen_ai.response.id` and `prompt_version`.

## Deep dive

### Off by default

| Library | Setting | Default |
| --- | --- | --- |
| Spring AI chat | `spring.ai.chat.observations.log-prompt`, `log-completion` | `false` |
| Spring AI tools | `spring.ai.tools.observations.include-content` | `false` |
| Spring AI vector store | `spring.ai.vectorstore.observations.log-query-response` | `false` |
| OTel GenAI instrumentations | `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` | `NO_CONTENT` |

In the semantic conventions, `gen_ai.input.messages` and `gen_ai.output.messages` are opt-in and flagged as likely to contain sensitive data.

### Why not the shared logs

- The whole team and every dashboard can read them.
- Log retention is often 30-90 days, not your customer-data policy.
- There's no redaction step; phone numbers, emails and card numbers sit there verbatim.

### A dedicated sample store

- An access-controlled `llm_sample` table, PII redacted before writing, 1-5% sampling, short retention.
- Store the template variables and `prompt_version`; templates live in Git.
- 2% of 100,000 calls a day is 2,000 samples, plenty for weekly quality scoring.

## Tips & follow-ups

- Change your mind when an audit requires keeping every answer: still a dedicated store, encrypted, access-controlled.
- Follow-up: "Debugging one specific case?" → enable temporarily for one tenant or consented request, with an expiry.
- **Common misconception:** logging only in staging is safe. Staging often holds copies of real data.
