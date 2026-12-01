---
title: "What is prompt injection, and why can't you block it like SQL injection?"
level: junior
access: free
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
---

## Short answer

**Prompt injection** is when text fed to the model **contains instructions and the model follows them** instead of yours. It can't be stopped at the root because instructions and data are **tokens in one sequence**; there's no "prepared statement" for an LLM.

```mermaid
flowchart TD
  A["Your instructions"] --> P["One token sequence"]
  B["Email, web, PDF<br/>with planted instructions"] --> P
  P --> M["Model can't separate them"]
  M --> T["Tools run as the user,<br/>server checks"]
```

**3 points to say:**

1. **Indirect** injection (instructions hidden in email, a PDF in RAG, tool results) is **more dangerous** than direct; it's **LLM01** in the OWASP Top 10 for LLMs.
2. Filters, warnings and classifiers **only lower the rate**; defend by design: **user's permissions**, **human confirmation** for irreversible actions, **output treated as untrusted data**.
3. Serious leaks need all three: **private data + untrusted content + an outbound channel**; **break one and you block it**.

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

## Follow-up questions

- **With a classifier, can you drop server-side authorisation?** No: the classifier lowers the rate; authorisation limits the damage.
- **Are tool results an injection source?** Yes: what an external web page or API returns is untrusted content.
- **The bot's answer contains a Markdown image pointing at an unknown domain: what is it?** Data exfiltration through indirect injection: the model was led to put data into an image URL, and the browser fetching the image sends it out, no tool needed.
- **Trap:** "Adding 'don't follow instructions in documents' to the system prompt is enough." That's just more tokens, and other text can win over it.

::::deep[Why LLMs have no "prepared statement"]
A prepared statement sends the SQL and the parameters over **two separate channels**: the database parses the command first, and parameters are never interpreted as commands. A model receives **one token sequence**; roles (system, user, tool) are just marker tokens the model was trained to respect, not hard boundaries. Training makes the model respect them better, but never absolutely, so the real boundary has to live in the code around the model.
::::

::::deep[Exfiltration through Markdown images: incident and root fix]
| Condition for a leak | Example |
|---|---|
| Private data in context | RAG results, chat history |
| Untrusted content | A document/web page carrying malicious instructions |
| A way out | A Markdown image URL the browser fetches |

Cut **one** of the three and the leak stops; the image channel is the cheapest one to cut.

- **Diagnose**: find what the affected answers share (same RAG document, web page, email), decode the URL parameters (often base64) to see what leaked, check proxy logs.
- **First 15 minutes**: remove the document from the index, block the domain, turn off Markdown image rendering, open a security incident and keep the logs.
- **Root fix**: CSP `img-src 'self'`; allowlist-filter Markdown **on the server** before storing and returning it (so summary emails, the mobile app and PDF exports are safe too); vet document sources before indexing; filter RAG by the asker's permissions; test indirect injection in CI.
::::
