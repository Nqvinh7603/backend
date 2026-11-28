---
title: "What is AGENTS.md, how does it differ from a README and CLAUDE.md, and what goes in it?"
level: mid
access: free
order: 350
tags: [agents-md, ai-agent, claude-code, developer-experience]
posts: [codebase-than-thien-voi-ai-agent]
related: [where-to-enforce-conventions-for-agents, agent-disables-flaky-tests, function-calling-who-executes-tools]
---

## Short answer

**AGENTS.md** is an open Markdown format, like **a README for coding agents**: build and test commands, structure, conventions. Many tools read it (Codex, Copilot coding agent, Cursor, Gemini CLI…), and **the file closest to the directory being edited takes precedence**. Claude Code reads AGENTS.md when the repo **has no CLAUDE.md**, or imports it with an **`@AGENTS.md`** line. Keep it **short, specific and verifiable**.

## 1. How does it differ from a README?

| | README | AGENTS.md |
|---|---|---|
| For | People | Coding agents |
| Contents | Introduction, setup, contributing | Exact commands with run times, code examples to imitate, conventions, things not to do |

The format is stewarded by the **Agentic AI Foundation** under the Linux Foundation.

## 2. What about Claude Code?

- It reads AGENTS.md when there's **no CLAUDE.md** in the working directory or its parents (since v2.1.277).
- If the repo already has a CLAUDE.md, add **`@AGENTS.md`** to import it: **one source** for every tool.
- The docs recommend each file stay **under 200 lines**; long files cost context and are followed less reliably.
- CLAUDE.md is **context**, not enforced configuration; to block an action, use a **hook**.

## 3. What should it contain?

| Section | Example |
|---|---|
| Commands | `./mvnw -q -pl order test` (about 20 s) |
| Structure | Packages by feature, a sample file to imitate |
| Conventions | "controllers call services" (plus: enforced by ArchitectureTest) |
| Don'ts | Don't edit migrations already on `main`, don't add `@Disabled` |

## 4. What shouldn't it contain?

- **Generic** advice ("write clean code").
- **A copy of the README**.
- **Secrets** or connection strings.

## Summary

- AGENTS.md: a README for agents, an open format read by many tools.
- The nearest file wins; multi-module repos get one per module.
- Claude Code: reads it without a CLAUDE.md, or via an `@AGENTS.md` import.
- Short (< 200 lines), specific, commands with run times.

## Follow-up questions

- **Is AGENTS.md enough to make agents follow conventions?** No: mandatory rules need automated checks.
- **Conflicting files?** The nearest file wins; direct instructions in chat override everything.
- **Trap:** "More rules is better." Long files are followed less well and eat context.

::::deep[Why note each command's run time]
An agent loops edit → run → read errors many times per task. Knowing `./mvnw -q -pl order test` takes 20 s while a full `verify` takes 14 minutes, it runs the fast command inside the loop and the full one only at the end. Without numbers, it either runs the slow command after every edit (very slow) or skips tests (risky).
::::
