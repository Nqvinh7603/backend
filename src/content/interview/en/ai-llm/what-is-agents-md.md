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

AGENTS.md is an open Markdown format, a README for coding agents: build and test commands, structure, conventions. Many tools read it (Codex, Copilot coding agent, Cursor, Gemini CLI...), and the file closest to the edited directory wins. Claude Code reads AGENTS.md when the repo has no CLAUDE.md, or imports it with an `@AGENTS.md` line. Keep it short, specific and checkable.

## Deep dive

### Versus a README

A README is for people: introduction, setup, contributing. AGENTS.md is for agents: exact commands with running times, code examples to imitate, conventions, things not to do. The format is stewarded by the Agentic AI Foundation under the Linux Foundation.

### With Claude Code

- Reads AGENTS.md when there's no CLAUDE.md in the working directory or its parents (since v2.1.277).
- If the repo already has CLAUDE.md, add `@AGENTS.md` to import it: one source for every tool.
- The docs advise under 200 lines per file; long files cost context and are followed less reliably.
- CLAUDE.md is context, not enforced configuration; to block an action, use a hook.

### Should contain

| Section | Example |
| --- | --- |
| Commands | `./mvnw -q -pl order test` (about 20 s) |
| Structure | package by feature, sample files to imitate |
| Conventions | "controllers call services" (plus: checked by ArchitectureTest) |
| Don't | don't edit migrations already on `main`, don't add `@Disabled` |

### Shouldn't contain

Generic sentences ("write clean code"), a copied README, secrets or connection strings.

## Tips & follow-ups

- Multi-module repos: one AGENTS.md per module; explicit chat instructions override everything.
- Follow-up: "Is AGENTS.md enough for the agent to follow conventions?" → no; mandatory rules need automated checks.
- Note each command's running time so the agent picks the fast one when iterating.
