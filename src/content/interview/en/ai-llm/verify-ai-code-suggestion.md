---
title: "An AI suggests a code change to fix a bug. How do you verify it before using it?"
level: junior
access: free
order: 710
subtopic: ai-written-code
tags: [ai-coding, code-review, testing, verification]
posts: [duyet-code-ai-viet]
related: [ai-written-tests-mutation-testing, reviewing-ai-generated-pr, unit-test-service-mockito-failure-path]
quiz:
  question: "An AI suggests `RestClient.Builder.retryPolicy(...)` to add retries. The IDE says the method doesn't exist. What do you do?"
  options:
    - "Keep asking the AI until it gives a version that compiles"
    - "Upgrade Spring Boot to the latest version; it's probably there"
    - "Write your own `retryPolicy` method to match the suggestion"
    - "Check the official docs for the exact Spring version you use"
  answer: 3
  why: "AI often invents plausible methods or borrows APIs from other versions. The official docs for your exact version are the source of truth; upgrading or inventing a method just to match the suggestion is backwards."
  wrong:
    - "The AI may just invent another method. Compiling does not make it the right way for your Spring version either."
    - "Nothing shows the method exists in any version. Upgrading just to match a suggestion is needless risk."
    - "Building a method to fit the suggestion is backwards. See what retry support Spring already has and use that."
---

## Short answer

Treat an AI suggestion as a draft from a stranger: understand every line, look the API up in the docs for your version, and have a test that reproduces the bug go from red to green.

```mermaid
flowchart TD
  B["Bug"] --> T["Write a reproducing test: red"]
  T --> A["Read the AI suggestion"]
  A --> D["Check docs for your version"]
  D --> G["Apply it: test goes green"]
  G --> S["Run the full suite, read the diff"]
```

**3 points to say:**

1. If you can't explain it, don't use it yet.
2. Red test first, green after.
3. The docs for your version are the reference.

## 1. Look the API up in the docs for your version

The AI says to add `.retryPolicy(...)` to `RestClient.Builder`. You paste it in and the IDE says there is no such method. AI often makes up plausible names like this, or borrows an API from another version.

Open `pom.xml` to see which Spring version you run, then read the docs for that version. Spring Framework 7, for example, already ships `@Retryable` and `RetryTemplate`. If you keep asking the AI until something compiles, you may end up with a workaround you don't understand.

## 2. Write a test that reproduces the bug first

Say an empty cart makes the API return 500. Write a test that sends an empty cart and expects 400, and check that it fails; now you know you understood the bug. Paste the suggestion in, and a green test means that bug is gone. Then run the whole suite to see whether anything else broke.

## 3. Four things to check in the diff

- A hidden error: a `try/catch` that swallows the exception turns the test green too.
- Edge cases: `null`, an empty list, two requests at once.
- Security holes: SQL built from strings, tokens in logs, SSL checks turned off.
- Changes that have nothing to do with the bug. Take them out to keep the diff small.

## Follow-up questions

- **What if the AI wrote the test too?** Remove the fix and run it again. If it stays green, it doesn't test this bug.
- **The interviewer asks "do you use AI?"** Answer honestly, then describe how you verify, following the steps above.
- **Trap:** It compiles, it runs on your machine, so you push. Your machine has one user, so a bug with two requests at once only shows up in production.
