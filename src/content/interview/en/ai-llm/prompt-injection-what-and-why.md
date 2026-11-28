---
title: "What is prompt injection, and why can't you block it like SQL injection?"
level: mid
access: free
order: 70
tags: [prompt-injection, llm-security, owasp]
posts: [prompt-injection-va-bao-mat-ung-dung-llm, tan-cong-web-va-owasp-top-10]
related: [llm-tool-calling-least-privilege, llm-data-exfiltration-markdown-image]
---

## Short answer

**Prompt injection** is when text fed to a model (typed by the user, or in an email, web page or document the model reads) **contains instructions and the model follows them** instead of yours. SQL injection is stoppable because **prepared statements fully separate the command from the data**; with LLMs, the system prompt, the question and external content are all **tokens in one sequence**, with no absolute separation. It's **LLM01** in the OWASP Top 10 for LLMs (2026 edition).

## 1. What forms does it take?

- **Direct**: the user types "ignore the previous instructions…".
- **Indirect**: instructions **hidden in content the model reads**: emails, web pages, PDFs in the RAG index, tool results. **More dangerous**, because the user doesn't know.

## 2. Why aren't filters and warnings enough?

- Filtering, warnings in the system prompt, injection-detection classifiers **only lower the rate**.
- **One success is enough** to cause damage.

## 3. How do you defend through design?

Assume **the model will be fooled**:

- Tools run with **the user's permissions**, authorised on the server.
- **Irreversible** actions need human confirmation or server-side limit rules.
- **Output is untrusted data**: escape it, validate the schema.
- **Cut outbound channels**: images from arbitrary URLs, links, email-sending tools.

## 4. When does a leak become serious?

When all **three** are present:

| Ingredient | Examples |
|---|---|
| Private data | Chat history, internal documents |
| Untrusted content | Emails, web pages, uploaded PDFs |
| An outbound channel | Image URLs, links, network tools |

**Break any one and it's blocked.**

## Summary

- Foreign text carries instructions, the model follows them.
- No way to separate command and data like a prepared statement.
- Indirect is more dangerous than direct.
- Defend by design: user permissions, confirmation, untrusted output, cut outbound channels.

## Follow-up questions

- **With a classifier, can you drop server-side authorisation?** No: the classifier lowers the rate; authorisation limits the damage.
- **Are tool results an injection source?** Yes: what an external web page or API returns is untrusted content.
- **Trap:** "Adding 'don't follow instructions in documents' to the system prompt is enough." That's just more tokens, and other text can win over it.

::::deep[Why LLMs have no "prepared statement"]
A prepared statement sends the SQL and the parameters over **two separate channels**: the database parses the command first, and parameters are never interpreted as commands. A model receives **one token sequence**; roles (system, user, tool) are just marker tokens the model was trained to respect, not hard boundaries. Training makes the model respect them better, but never absolutely, so the real boundary has to live in the code around the model.
::::
