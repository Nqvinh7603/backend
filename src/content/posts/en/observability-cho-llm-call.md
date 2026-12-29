---
title: "Observability for LLM calls: traces, tokens, cost and quality"
description: "The LLM bill went from $1,200 to $9,800 in a month, and the log only shows a path and 4.2 seconds. What else to record for each call, which numbers belong in metrics and which in traces, and why customer questions are not logged by default."
date: 2026-11-27
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [observability, opentelemetry, llm, token-usage, micrometer, spring-ai, cost]
coverIcon: "opentelemetry"
---

> **Backend in the AI era** series: [1. Calling an LLM from the backend](/en/posts/goi-llm-tu-backend) · [2. LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection and LLM application security](/en/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Reviewing AI-written code](/en/posts/duyet-code-ai-viet) · [5. RAG with pgvector](/en/posts/rag-postgresql-pgvector) · [6. Hybrid search](/en/posts/tim-kiem-lai-full-text-vector-rerank) · **7. Observability for LLM calls** · [8. Evaluating LLM output](/en/posts/danh-gia-output-llm) · [9. Tool calling and agents](/en/posts/goi-tool-va-agent-trong-backend) · [10. An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent)

:::summary
On the same endpoint, one request uses 800 tokens and the next 40,000, so timing alone won't show where the money goes. For each LLM call, record input and output tokens, the model, the feature that made the call and the prompt version. Values with few variations become metric labels, user and conversation ids go on the trace, and the content itself isn't recorded by default.
:::

::::sheet
### Fields to record for each LLM call
| Field | Example |
| --- | --- |
| requested / returned model | `some-model-latest` / `some-model-2026-09-12` |
| input, output, cache-read tokens | 3,200 / 450 / 2,800 |
| duration, time to first token | 4.2 s / 0.6 s |
| `finish_reason` | `stop`, `length`, `tool_calls` |
| feature, prompt version | `support-reply`, `v7` |

### OpenTelemetry GenAI span names
A span is named `{gen_ai.operation.name} {gen_ai.request.model}` and has kind `CLIENT`. The names are in Development status and may change.

- Model: `gen_ai.provider.name`, `gen_ai.request.model`
- Tokens: `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`

### Logging prompt content
OpenTelemetry records `gen_ai.input.messages` and `gen_ai.output.messages` only if you opt in. In Spring AI, `log-prompt` and `log-completion` default to `false`.

### Remember
- Metric labels need few values; IDs go on traces.
- Store tokens, then compute cost from a price table.
- Watch the `finish_reason = length` rate.
### Interview points
- Which request costs most? → Read the tokens on each span in the trace.
- Is the new prompt worse? → Compare metrics by `prompt_version`.
- Can you log prompts? → Not by default. If needed, sample, redact PII and set an expiry.
### Common mistakes
- Putting `user_id` in a metric label.
- Logging full prompts in production.
- Measuring duration but not tokens.
::::

Last month's LLM bill was $1,200. This month's is $9,800. You open the log and every line looks the same: `POST /support/reply 200 4.2s`. It took the team three days to find the cause, version `v7` of the prompt. It sent the entire conversation history on every turn, so a 30-turn session could send 40,000 tokens for one question.

For an ordinary API that log line would be enough. With an LLM, two requests that look identical from the outside can differ in price by a factor of ten or more.

## Fields to record for each LLM call

What that log line lacks most is input and output tokens. Next comes `finish_reason`, which tells you whether the model stopped by itself or was cut off at the limit. The provider already returns both in every response, so you only have to read and record them.

Two more things the provider can't know, so you attach them yourself: which feature is calling, and which version of the prompt. With `prompt_version` in place, the `v7` problem shows up within minutes, because the chart splits into two lines.

Behind the scenes, one customer question often becomes several calls: search the documents, ask the model, run a tool, ask again. A trace ties them together so you can see which round used the most tokens:

```mermaid
flowchart LR
  H["HTTP span"] --> R["retrieval span"]
  H --> C["chat span<br/>model, tokens in/out"]
  C --> T["execute_tool span"]
  C --> M["metrics: tokens, duration<br/>by feature + prompt"]
```

OpenTelemetry has a shared set of names for this, all starting with `gen_ai.`. It isn't stable yet and has changed several times, so before drawing a dashboard, open `/actuator/prometheus` and see which names your library version really emits.

## Choosing labels for token metrics in Micrometer

Spring AI already measures time and tokens. You add a small advisor for the two business labels:

```java
class LlmUsageAdvisor implements CallAdvisor {
    private final MeterRegistry meters;
    LlmUsageAdvisor(MeterRegistry meters) { this.meters = meters; }
    public String getName() { return "llm-usage"; }
    public int getOrder() { return 0; }          // inside the tool loop: runs on every model call
    public ChatClientResponse adviseCall(ChatClientRequest req, CallAdvisorChain chain) {
        ChatClientResponse res = chain.nextCall(req);
        Usage u = res.chatResponse().getMetadata().getUsage();
        Tags tags = Tags.of(
            "feature", String.valueOf(req.context().getOrDefault("feature", "unknown")),
            "prompt_version", String.valueOf(req.context().getOrDefault("prompt_version", "unknown")),
            "model", res.chatResponse().getMetadata().getModel());
        meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
        meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
        Long cached = u.getCacheReadInputTokens();   // already part of input, but cheaper, so count it separately
        if (cached != null) meters.counter("llm.tokens", tags.and("type", "cache_read")).increment(cached);
        return res;
    }
}
// Call with: .advisors(a -> a.param("feature", "support-reply").param("prompt_version", "v7"))
```

Notice that each label here has few values: a dozen features, a few prompt versions, a few models. Every combination of labels is a series that Prometheus keeps in memory. With 50,000 users, adding `user_id` as a label can multiply the number of series by up to 50,000. User and conversation ids belong on the trace, where each request is a separate record anyway.

So for "which feature costs the most", look at the metrics. For "why did this request use 40,000 tokens", open the trace.

## Calculating LLM cost from tokens and setting alerts

Multiplying by the price and storing dollars is convenient, but when the provider changes its prices, the code keeps running and the amounts it records are wrong. Record only tokens, keep the price table in the dashboard, and multiply when you look.

Once you have the numbers, set a daily alert: any feature above 150% of its 7-day average. In the `v7` case it would have gone off on the first day. Two more are worth having: the rate of truncated answers (`finish_reason = length`), and the number of model calls per request, which jumps when an agent keeps calling a tool in a loop.

## Keeping prompt content out of production logs

During an investigation everyone wants to read the real prompt. But it contains names, phone numbers, sometimes medical details, and many people can read the logs. Spring AI has content logging off (`log-prompt` and `log-completion` are `false`), so leave it that way in production.

When you need samples to judge quality, take about 1 to 5% of calls, mask personal details, and keep them in a separate table that deletes rows after 14 to 30 days, with the `response.id` to link back to the trace. It is less convenient than turning on a setting, but you will have an answer when a customer asks where their data is.

## Exercises

### Exercise 1: Measuring LLM cost per user

AI wrote this to "measure the cost of each user". A week later Prometheus is using 14 GB of RAM. Find the bugs and fix them.

```java
meters.counter("llm.tokens",
    "user", req.context().get("userId").toString(),
    "question", userText.substring(0, Math.min(80, userText.length())),
    "model", model).increment(u.getTotalTokens());
```

::::deep[Solution for Exercise 1]
`user` and `question` have an unlimited number of values. With 50,000 users each typing different questions, that is millions of series.

The customers' questions also end up in the metrics system, where nobody masks personal details and nothing has a deletion date.

Two smaller bugs: `getTotalTokens()` adds input and output together, so you can't turn it into money, since the two have different prices. And `get("userId").toString()` throws a `NullPointerException` when the value is missing.

The fix: keep only `feature`, `prompt_version`, `model` and `type` as labels. For cost per user, add up into a table `llm_usage(user_id, day, input_tokens, output_tokens)`, or take it from the traces.
::::

### Exercise 2: Output tokens jump after a prompt version change

On Thursday afternoon `prompt_version` moved from `v12` to `v13`. Output tokens p95 went from 420 to 1,024, the `finish_reason = length` rate from 0.5% to 38%, and p95 duration from 4 to 11 seconds. What do these numbers tell you, and what do you do?

::::deep[Solution for Exercise 2]
1,024 is too round a number: it is `max_tokens`. Prompt `v13` makes the model write far more, perhaps because somebody deleted "answer in at most 5 sentences". 38% of the answers are cut off, and writing more takes longer.

In the first 15 minutes, switch the `prompt_version` flag back to `v12`. This is why prompts should be switchable by configuration, without waiting for a deploy.

The real fix: compare the two prompts, rerun the golden question set with a length check included, and alert when the `length` rate goes above 5%.
::::

## Useful phrases for interviews

- "We track token usage per feature and per prompt version."
- "User ID is a high-cardinality label, so it goes on the trace, not the metric."
- "We follow the OpenTelemetry GenAI semantic conventions."
- "Content capture is off by default and sampled when enabled."
- "PII redaction runs before anything is stored."
- "A spike in the `length` finish reason means answers are being truncated."
- "Every metric is tagged with the prompt version so we can compare releases."
