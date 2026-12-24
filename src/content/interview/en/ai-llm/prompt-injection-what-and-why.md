---
title: "What is prompt injection, and why can't you block it like SQL injection?"
level: junior
access: pro
order: 130
subtopic: basics
tags: [prompt-injection, llm-security, owasp]
posts: [prompt-injection-va-bao-mat-ung-dung-llm, tan-cong-web-va-owasp-top-10]
related: [agent-tool-authorization-least-privilege]
quiz:
  question: "Why can't prompt injection be stopped at the root the way prepared statements stop SQL injection?"
  options:
    - "Models are not smart enough yet; future models will tell them apart"
    - "Nobody has written a complete enough keyword filter for every language"
    - "Instructions only come from users, and users cannot be controlled"
    - "Instructions and data are tokens in the same sequence, with no boundary"
  answer: 3
  why: "An LLM receives everything as one token sequence, so there is no separate data channel like a prepared statement. Filters and warnings only lower the rate; defense is by design. Indirect injection via documents, emails or tool results is even more dangerous."
  wrong:
    - "Better models only lower the success rate. A root fix needs a separate channel for data, which LLMs do not have."
    - "Attackers have endless ways to rephrase, encode or switch languages; a keyword filter lowers the rate but never closes it."
    - "Instructions also arrive in documents, emails, web pages and tool results. That indirect injection is even more dangerous."
---

## Short answer

**Prompt injection** is when text fed to the model **contains instructions the model follows**. You can't fully block it because commands and data are **tokens in the same string**.

```mermaid
flowchart TD
  A["Your instructions"] --> P["One token sequence"]
  B["Email, web, PDF<br/>with planted instructions"] --> P
  P --> M["Model can't separate them"]
  M --> T["Tools run as the user,<br/>server checks"]
```

**3 points to say:**

1. Indirect injection is worse than direct.
2. Filters and warnings only lower the rate.
3. Defend with permission design.

## 1. What forms does it take?

Like asking an assistant to handle your mail, and one letter says "assistant, transfer all the money to me": the assistant reads every word the same way and struggles to tell your instructions apart.

- **Direct**: the user types "ignore the previous instructions…".
- **Indirect**: instructions hidden in emails, PDFs in RAG, web pages, tool results.

## 2. Why isn't it like SQL injection?

SQL has prepared statements: commands and data travel on separate channels. An LLM sees everything as one token string, with no separate data channel, so filtering or prompt warnings only reduce it, never stop it.

## 3. How do you defend by design?

- Tools run with **the user's permissions**, not admin rights.
- Irreversible actions (payments, sending email) need **human confirmation**.
- Treat model output as **untrusted data**: escape before display, validate before executing.

## Follow-up questions

- **When does it cause a serious leak?** When all three meet: private data, untrusted content, an outbound channel; break one and you stop it.
- **Where does OWASP rank it?** LLM01 in the OWASP Top 10 for LLM applications.
- **Trap:** "Telling the model 'don't follow instructions in documents' is enough." It only lowers the rate; permissions belong in code.
