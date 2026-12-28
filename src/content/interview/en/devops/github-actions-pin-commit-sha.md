---
title: "Why pin third-party GitHub Actions to a commit SHA instead of `@v4`?"
level: mid
access: pro
order: 970
subtopic: delivery
tier: extended
tags: [github-actions, supply-chain, ci, security]
posts: [ci-cd-pipeline-cho-backend]
related: [github-actions-spring-boot-pipeline, secrets-management-ci-kubernetes, merge-queue-two-green-prs-break-main]
quiz:
  question: "A workflow uses `uses: some-org/changed-files@v45`. An attacker takes over the action's repo and points tag `v45` at a malicious commit. Next CI run?"
  options:
    - "It runs the malicious code with the job's permissions and secrets, because the tag moved and the workflow did not"
    - "GitHub blocks it because the tag was changed"
    - "It still runs the old code because GitHub caches actions by tag"
    - "It is fine as long as your own repo is private"
  answer: 0
  why: "A Git tag is just a pointer; the action's owner (or whoever hijacks it) can move it any time. The tj-actions/changed-files incident in March 2025 did exactly that: more than 23,000 repos used the action and secrets were printed to CI logs. A commit SHA cannot be moved."
  wrong:
    - "Moving a Git tag is normal behaviour; by default GitHub does nothing to stop it."
    - "Each job fetches the action by its ref at run time, so it runs whatever the tag points to now."
    - "A private repo still downloads the action from the hijacked repo and runs it with its own secrets."
---

## Short answer

A tag like `@v4` can be moved. Whoever takes over the action's repo can point it at malicious code that runs with your job's secrets. A commit SHA is fixed.

| How you pin | Can it change after your review? | Use when |
| --- | --- | --- |
| `@main` | yes, every commit | never |
| `@v4` (tag) | yes, by anyone with write access | GitHub's own `actions/*`, if you accept the risk |
| `@<40-char SHA>` | no | third-party actions, by default |

**3 points to say:**

1. Tags move, SHAs do not.
2. Actions run with the job's token and secrets.
3. Pin the SHA, update with Dependabot.

## 1. The tj-actions case: tags moved to a commit that printed secrets

In March 2025 the tags of the `tj-actions/changed-files` action were pointed at a commit that printed secrets to CI logs. More than 23,000 repos used it. Not a character changed in their workflow files, but on every run the runner downloads whatever the tag points to at that moment ([StepSecurity report](https://www.stepsecurity.io/blog/harden-runner-detection-tj-actions-changed-files-action-is-compromised)).

A private repo is exposed too, since the action still comes from the hijacked repo.

## 2. Pin the full 40-character SHA and let Dependabot upgrade it

```yaml
permissions:
  contents: read      # minimal permissions for GITHUB_TOKEN
steps:
  - uses: some-org/changed-files@9f3c2e1b7a4d5c6e8f0a1b2c3d4e5f6a7b8c9d0e # v46.0.1
```

The `# v46.0.1` comment tells readers which version the SHA belongs to. With `package-ecosystem: github-actions` in the Dependabot config, a new version arrives as a PR for you to review. Repo and organization settings also have an option to require actions pinned to a full-length SHA; turn it on.

## 3. What a SHA pin does not cover

The SHA freezes only the action you call. If that action calls others by tag, or pulls a Docker image by tag, those inner parts can still change. So limit the damage malicious code could do:

- Keep deploy secrets in an environment with required reviewers, where test jobs can't read them.
- Replace long-lived access keys with OIDC, whose tokens expire after a short time.

## Follow-up questions

- **What if AI wrote a workflow using `@main`?** Ask for a change, because every new commit of theirs would run straight in your CI.
- **A full pipeline for Spring Boot?** See [A GitHub Actions pipeline for Spring Boot](https://steelreed.com/en/interview/devops/github-actions-spring-boot-pipeline/).
- **Trap:** Pin a SHA and forget it, and you stop getting security fixes as well. You still have to upgrade, through a reviewed PR.
