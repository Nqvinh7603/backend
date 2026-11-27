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

Prompt injection is when text fed to the model (typed by the user, or inside an email, web page or document the model reads) contains instructions and the model follows them instead of yours. SQL injection can be blocked because a prepared statement fully separates the statement from the data; with an LLM, the system prompt, the question and outside content are all tokens in one sequence, with no absolute separation. It's LLM01 in the OWASP Top 10 for LLM applications (2026 edition).

## Deep dive

- **Direct**: the user types "ignore the previous instructions…".
- **Indirect**: instructions hidden in content the model reads: emails, web pages, PDFs in the RAG index, tool results. More dangerous because the user doesn't know.
- Filters, warnings in the system prompt and injection classifiers only lower the rate; one miss is enough.

So the defence is design, assuming the model will be fooled:

- Tools run with the user's permissions, checked on the server.
- Irreversible actions need a human confirmation or a server-side limit rule.
- Output is untrusted data: escape it, check its schema.
- Close channels that send data out (images from arbitrary URLs, links, email tools).

## Tips & follow-ups

- Follow-up: "When is a leak serious?" → when three things meet: private data, untrusted content, a channel out. Break one and it's blocked.
- **Common misconception:** "Adding 'don't follow instructions in documents' to the system prompt is enough."
