---
title: "What is a GitLab Runner? Shared vs project runners, docker vs shell executors?"
level: mid
access: pro
order: 1040
subtopic: ci-servers
tags: [gitlab-ci, ci-cd, docker, security]
posts: [ci-cd-pipeline-cho-backend]
related: [gitlab-ci-needs-dag-rules, gitlab-ci-spring-boot-pipeline, jenkins-agents-kubernetes-pods]
quiz:
  question: "The deploy job must run on a runner inside the private network with SSH access to production. Other jobs use shared runners. How?"
  options:
    - "A dedicated runner tagged `prod-deploy`, marked protected; the deploy job sets `tags: [prod-deploy]`"
    - "Run everything on shared runners, keep the SSH key in a plain variable"
    - "Install a shell executor on a dev laptop and turn it on to deploy"
    - "Bake the SSH key into the build image's Dockerfile"
  answer: 0
  why: "Tags pick the runner for a job. A protected runner only takes jobs from protected branches or tags, so code on a feature branch never touches production access."
  wrong:
    - "Shared runners are not inside the internal network. And a plain variable lets a job on any branch read the SSH key."
    - "A dev laptop is not always on, and a production SSH key on a personal machine cannot be controlled."
    - "The key stays in an image layer. Anyone who can pull the image can extract it."
---

## Short answer

A **runner** is the program that picks up jobs from GitLab and runs them. **Shared runners** (now called instance runners) serve everyone; **group/project runners** belong to one team. The **executor** decides where the job runs; **tags** pick the runner.

| Executor | Pros | Cons |
|---|---|---|
| shell | simple, uses tools on the machine | jobs dirty the machine, risky |
| docker | a clean container per job | building images needs extra tools |
| kubernetes | a pod per job, scales | needs a cluster |

**3 points to say:**

1. Tags pick the runner.
2. Docker executor is the default for builds.
3. Deploy runners must be protected.

## 1. How does a job pick a runner?

Runners are drivers and tags are licence classes: the truck only goes to a driver with a truck licence.

```yaml
deploy:
  tags: [prod-deploy]
  script: ./deploy.sh
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
```

The runner registers with tag `prod-deploy` and is marked protected, so it only takes jobs from protected branches.

## 2. Building Docker images on a docker executor?

- **Docker-in-Docker** (`services: [docker:dind]`): needs privileged mode, risky.
- **Buildah, rootless BuildKit**: build without a daemon or privileged mode.
- Mounting `/var/run/docker.sock`: the job controls the host's Docker, close to root.

## Follow-up questions

- **Job stuck in `pending`?** No runner has all the tags the job asks for, or the runner is offline.
- **Shared runners on GitLab.com cost money?** Billed per minute; with many builds, self-hosting is cheaper.
- **Trap:** a shell runner on the production server that takes jobs from every branch: anyone who opens a merge request can run commands on production.
