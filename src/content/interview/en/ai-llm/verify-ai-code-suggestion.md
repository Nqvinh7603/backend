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

Treat an AI suggestion as **a draft from a stranger**: understand every line, **check the API against the official docs** for your version, and **have a test that reproduces the bug**.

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

## 1. What do you check?

Like copying a classmate's homework: you must understand it, because you're the one being asked.

- **Does the API exist**: the method, annotation or property in the version you run.
- **Does it fix the root cause**: or just hide the symptom, like a `try/catch` that swallows the error.
- **Edge cases**: `null`, an empty list, two requests at once.
- **Security**: string-built SQL, tokens in logs, disabled SSL checks.

## 2. Why the test first?

- A red test proves you understood the bug.
- Green after the change proves the suggestion really fixes it.
- Run the whole suite so nothing else broke; the smaller the diff, the easier to check.

## Follow-up questions

- **The AI wrote the test too?** Check the test goes red when you remove the fix; a test that can't fail is useless.
- **Interviewer asks "do you use AI?"** Answer honestly and describe how you verify; that's what they want to hear.
- **Trap:** "It compiles and runs on my machine, so it's right." Running code can still have wrong logic, missed edge cases or a security hole.
