---
title: "The LLM provider slows down and returns 429, and the whole service goes down with it: how do you diagnose and fix it?"
level: senior
access: pro
order: 30
tags: [llm, incident, bulkhead, circuit-breaker, fallback]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-call-timeout-retry-deadline, circuit-breaker-bulkhead-cascading-failure]
---

## Short answer

It's a cascading failure: slow LLM calls plus retries hold threads for a long time, and the LLM shares a thread pool with critical APIs, so when the pool runs dry everything fails together. Right now, switch the feature off with a feature flag or cut LLM traffic; the root fix is a dedicated bulkhead, an overall deadline, one retry layer honouring `retry-after`, a circuit breaker and a fallback.

## Deep dive

### Symptoms

- LLM call p99 jumps (4 s to 38 s), the 429 rate climbs, web threads are 100% busy, and APIs that don't use the LLM fail too.
- An LLM provider's 429 is usually counted in tokens per minute, not just requests per minute: long prompts hit the limit early.

### The first 15 minutes

1. Turn the feature off, or down to a small share of users, with a feature flag.
2. Reduce retries and lower timeouts; once threads are released, the other APIs recover.
3. Record the numbers (tokens per minute, 429 rate) to request a higher rate limit.

### Root fix

- Bulkhead: at most N concurrent LLM calls; when full, return the fallback immediately.
- A circuit breaker (Resilience4j) that opens on error rate and slow-call rate.
- An ordered fallback: another region or provider → a smaller model → a default answer; log which branch was used.
- Roll the feature out gradually (canary) by measured tokens per minute.

## Tips & follow-ups

- Follow-up: "What's risky about falling back to another model?" → prompts and quality checks were written for the primary model; the fallback needs its own checks.
- Bonus points: separate saving traffic now (feature flag) from fixing the root cause (resource isolation).
