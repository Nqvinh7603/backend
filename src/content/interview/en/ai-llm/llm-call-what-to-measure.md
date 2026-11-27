---
title: "What should you measure for an LLM call in production?"
level: mid
access: free
order: 260
tags: [observability, opentelemetry, llm, token-usage]
posts: [observability-cho-llm-call]
related: [llm-cost-spike-investigation, llm-prompt-content-logging-pii, how-to-test-llm-output]
---

## Short answer

For every call: the requested and actually returned model, input tokens, output tokens, cache-read tokens, duration (and time to first token when streaming), `finish_reason`, plus two business labels, feature and prompt version. OpenTelemetry has GenAI semantic conventions for these attributes, such as `gen_ai.request.model` and `gen_ai.usage.input_tokens`, but they're still in Development status, so names still change.

## Deep dive

### Why logs usually aren't enough

Cost and quality vary per request, not per endpoint. One user request can become several calls: retrieval, a few chat turns, tool calls; each turn resends the whole context. A log line `POST /reply 200 4.2s` can't tell you which request burned 40,000 tokens.

### OpenTelemetry GenAI attributes

| Level | Examples |
| --- | --- |
| Required | `gen_ai.operation.name` (`chat`, `embeddings`, `execute_tool`...), `gen_ai.provider.name` |
| Recommended | `gen_ai.response.model`, `gen_ai.response.finish_reasons`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens` |
| Opt-in | `gen_ai.input.messages`, `gen_ai.output.messages` (sensitive data) |

Span name `{gen_ai.operation.name} {gen_ai.request.model}`, kind `CLIENT`.

### Splitting signals

- **Metrics**: low-cardinality labels (model, feature, `prompt_version`, token type). Never `user_id` or `conversation_id` as labels.
- **Traces**: per-request detail, tokens per span.
- **Content**: only when needed, PII-redacted, sampled, short retention.

Spring AI emits observations through Micrometer out of the box: `gen_ai.client.operation`, `gen_ai.client.token.usage`, `spring.ai.tool`, `db.vector.client.operation`.

## Tips & follow-ups

- Mention renamed attributes: `gen_ai.system` became `gen_ai.provider.name`, `prompt_tokens` became `input_tokens`; dashboards must follow what your library really emits.
- Store tokens and compute cost in the dashboard from a price table; price changes need no code change.
- The returned model can differ from the requested one when you use an alias; group quality by the returned model.
