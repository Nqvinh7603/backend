---
status: hidden
title: "GitLab CI, GitHub Actions or Jenkins: when do you pick which?"
level: mid
access: pro
order: 1080
subtopic: ci-servers
tags: [ci-cd, gitlab-ci, github-actions, jenkins]
posts: [gitlab-ci-cho-spring-boot, ci-cd-pipeline-cho-backend]
related: [gitlab-ci-spring-boot-pipeline, github-actions-spring-boot-pipeline, jenkins-declarative-pipeline-basics]
quiz:
  question: "A company keeps its code on self-hosted GitLab inside its network, and code may not leave for the cloud. A new team needs CI. What fits best?"
  options:
    - "GitHub Actions with GitHub-hosted runners, as it is the most popular"
    - "GitLab CI with self-hosted runners, right next to the repo"
    - "A new Jenkins, because only Jenkins can run inside a private network"
    - "No CI: build on developer laptops and copy the jar to the server"
  answer: 1
  why: "CI that lives where the code lives is the least work: GitLab CI is already there and self-hosted runners keep code inside. Jenkins can run internally too, but it adds another system to operate."
  wrong:
    - "GitHub-hosted runners run in GitHub's cloud, so code would leave the private network; the code is not on GitHub either."
    - "A self-hosted GitLab Runner also runs inside the network; Jenkins only adds another system to maintain."
    - "Without CI no tests run automatically, and each build depends on one developer's laptop."
---

## Short answer

Use the CI that comes with wherever your code lives: GitHub Actions for GitHub, GitLab CI for GitLab. Jenkins fits when the company already runs it, needs unusual plugins and has someone to operate it.

| | GitHub Actions | GitLab CI | Jenkins |
|---|---|---|---|
| Config | `.github/workflows/*.yml` | `.gitlab-ci.yml` | `Jenkinsfile` |
| Runs on | GitHub or self-hosted runners | GitLab or self-hosted runners | self-hosted agents |
| Extensions | Marketplace actions | templates, components | plugins |
| Who operates it | GitHub | GitLab (or you, self-hosted) | you |

**3 points to say:**

1. Pick by where the code lives.
2. Jenkins is powerful but costly to operate.
3. Same concepts everywhere: jobs, runners, secrets.

## 1. What the three CI tools have in common

Push a commit and all three do much the same thing: read a config file from the repo, hand the job to a machine (a runner, or an agent in Jenkins), and that machine fetches the code and runs `./mvnw verify`. All three also store secrets and can wait for approval before production, so once you know one, moving to another is mostly new syntax.

## 2. Choosing GitLab CI for a repo on internal GitLab

GitLab CI is already part of GitLab, so you only install a runner inside the network. Jenkins would run there too, but you'd have another server to set up and maintain.

If the repo is on GitHub, the same reasoning leads to GitHub Actions.

## 3. When Jenkins still makes sense

The company has many Jenkins jobs that work well, or it must connect to an old system that only a Jenkins plugin supports. In return, upgrades, plugins and backups are all yours.

## 4. Keep pipeline logic in repo scripts

If the pipeline only calls `./mvnw verify` and `./deploy.sh`, switching tools means rewriting a few dozen lines of config. If the logic is packed into YAML, you rewrite that logic as well.

## Follow-up questions

- **When do you self-host runners?** When jobs must reach the internal network, need bigger machines, or cloud minutes cost too much.
- **Is Jenkins obsolete?** No, banks still use it a lot, but new projects rarely pick it.
- **Trap:** Picking the tool with the most features when nobody on the team can upgrade it. The day CI breaks, everyone stops deploying.
