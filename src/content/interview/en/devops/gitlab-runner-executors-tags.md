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

A runner is the program that picks up jobs from GitLab and runs them. Shared runners (now called instance runners) serve everyone; group and project runners belong to one group or project. The executor decides what environment the job runs in, and tags pick the runner.

| Executor | Pros | Cons |
|---|---|---|
| shell | simple, uses tools on the machine | jobs dirty the machine, risky |
| docker | a clean container per job | building images needs extra tools |
| kubernetes | a pod per job, scales | needs a cluster |

**3 points to say:**

1. Tags pick the runner.
2. Docker executor is the default for builds.
3. Deploy runners must be protected.

## 1. How the deploy job reaches the right machine

A runner keeps asking GitLab whether there is a job for it. GitLab hands one over only if the runner has every tag the job lists. The job below asks for `prod-deploy`, so shared runners can't take it, while the runner inside the private network, registered with that tag, can.

```yaml
deploy:
  tags: [prod-deploy]
  script: ./deploy.sh
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
```

A tag alone isn't safe, because anyone who can edit `.gitlab-ci.yml` on their own branch can write `tags: [prod-deploy]` too. So mark this runner protected, and it will only take jobs from protected branches or Git tags. Make the SSH key a protected variable as well, or a job on any branch can read it.

## 2. Building an image when the job is already in a container

The docker executor gives each job a clean container, but there is no Docker daemon in it for `docker build` to talk to. You have three options:

- Buildah or rootless BuildKit: no daemon and no privileged mode. Try this first.
- Docker-in-Docker (`services: [docker:dind]`): familiar, but the runner needs privileged mode.
- Mounting `/var/run/docker.sock`: the job controls the host's Docker, which is close to root.

## Follow-up questions

- **A job is stuck in `pending`, what do you check?** Whether any runner has all the tags, and whether it is online.
- **Do shared runners on GitLab.com cost money?** They are metered per minute with a quota; with many builds, self-hosting is usually cheaper.
- **Trap:** Putting a shell runner on the production server and letting it take jobs from every branch. Anyone who can push a branch can then run commands on production.
