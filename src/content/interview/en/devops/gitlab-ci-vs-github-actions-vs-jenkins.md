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

First rule: **CI follows where the code lives**. Code on GitHub means **GitHub Actions**; on GitLab, **GitLab CI**. **Jenkins** fits when the company already has it, needs to run in a closed network with unusual integrations, and someone owns operating it.

| | GitHub Actions | GitLab CI | Jenkins |
|---|---|---|---|
| Config | `.github/workflows/*.yml` | `.gitlab-ci.yml` | `Jenkinsfile` |
| Runs on | GitHub or self-hosted runners | GitLab or self-hosted runners | self-hosted agents |
| Extensions | Marketplace actions | templates, components | plugins |
| Who operates it | GitHub | GitLab (or you, self-hosted) | you |

**3 points to say:**

1. Pick by where the code lives.
2. Jenkins is powerful but costly to operate.
3. Same concepts everywhere: jobs, runners, secrets, environments.

## 1. What do the three share?

Like three car brands: all have a wheel, brakes and a pedal; they differ in servicing and where you refuel.

- **Jobs / stages** run build, test and deploy commands.
- **Runners / agents** are the machines that run jobs.
- **Secrets** and **environments** with approval before production.

## 2. When do you pick which?

- **GitHub Actions**: repo on GitHub, open source, lots of ready-made actions.
- **GitLab CI**: repo on GitLab, self-hosted inside the network, registry + CI + issues in one place.
- **Jenkins**: many existing Jenkins jobs, legacy systems, special plugins; someone owns upgrades.

## 3. What do you lose by switching?

Little, if the pipeline calls **scripts in the repo** (`./mvnw verify`, `./deploy.sh`) instead of stuffing logic into YAML. The CI file is then a thin caller, and switching means rewriting a few dozen lines.

## Follow-up questions

- **When self-hosted runners?** To reach the internal network, for bigger machines, or when cloud minutes cost too much.
- **Is Jenkins obsolete?** No; it is everywhere in banks and large companies, but new projects rarely pick it.
- **Trap:** choosing "the most powerful tool" instead of the one the team can actually run.
