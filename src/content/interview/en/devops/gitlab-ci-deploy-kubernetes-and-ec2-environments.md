---
title: "One GitLab CI pipeline deploys the same app to both Kubernetes and EC2: how do you handle environments, approvals and rollback per target?"
level: senior
order: 1100
subtopic: ci-servers
access: pro
tags: [gitlab-ci, kubernetes, aws-ec2, deployment, rollback]
posts: [gitlab-ci-cho-spring-boot]
related: [gitlab-ci-spring-boot-pipeline, gitlab-ci-needs-dag-rules, gitlab-runner-executors-tags, kubernetes-rolling-update-rollback, aws-asg-instance-refresh-change-instance-type]
quiz:
  question: "Release `v42` is broken on EC2 but fine on Kubernetes. What's the cleanest rollback in GitLab?"
  options:
    - "Revert the commit and wait for a full rebuild for both targets"
    - "In Environments, pick `production/ec2` and click Rollback to rerun the `v41` deploy job for EC2 only"
    - "Delete the `v42` tag from the registry"
    - "Rerun the Kubernetes deploy job for `v41`"
  answer: 1
  why: "Each target is its own environment with its own deploy history. Rollback reruns the old deploy job with the old artifact, without rebuilding, and leaves the healthy Kubernetes target alone."
  wrong:
    - "It works but slowly: a rebuild and a redeploy of healthy Kubernetes too, while the `v41` artifact already exists."
    - "Deleting a tag changes nothing that is running: EC2 stays on `v42` until another deploy job runs."
    - "That job rolls back the healthy target; EC2 stays on the broken `v42`."
---

## Short answer

Build once and deploy the same artifact everywhere. Kubernetes and EC2 each get their own job and environment, so approvals and rollback are separate too.

```mermaid
flowchart LR
  B["build: image + jar"] --> S["staging<br/>automatic"]
  S --> K["production/k8s<br/>helm --atomic"]
  S --> E["production/ec2<br/>instance refresh"]
```

**3 points to say:**

1. Build once, deploy the same bits.
2. One environment per target.
3. Each target rolls itself back when health checks fail.

## 1. Deploy EC2 with instance refresh, not an SSH loop

After the `v42` release Kubernetes runs the new version, but only 2 of the 6 EC2 hosts do. The EC2 job loops over the hosts with SSH. It failed on host 3 and stopped, yet the script still exited 0, so GitLab called it a success.

Replace the loop with a new launch template and an Auto Scaling Group instance refresh, with auto rollback on. The command that starts a refresh returns immediately, so the script has to wait for the result and exit non-zero when the refresh fails.

## 2. Separate jobs and environments for Kubernetes and EC2

```yaml
.deploy:
  stage: deploy
  rules: [{ if: $CI_COMMIT_TAG, when: manual }]
  id_tokens: { AWS_TOKEN: { aud: sts.amazonaws.com } }   # OIDC, no access keys
deploy_k8s:
  extends: .deploy
  environment: { name: production/k8s, deployment_tier: production }
  resource_group: prod-k8s
  script: helm upgrade --install api ./chart --set image.tag=$CI_COMMIT_TAG --atomic --timeout 5m
deploy_ec2:
  extends: .deploy
  environment: { name: production/ec2, deployment_tier: production }
  resource_group: prod-ec2
  script: ./deploy/ec2-instance-refresh.sh "$CI_COMMIT_TAG"
```

`helm --atomic` rolls back by itself if the pods aren't up within 5 minutes (Helm 4 calls the flag `--rollback-on-failure`). `resource_group` keeps two deploys to the same target from overlapping.

To limit who can press deploy, use protected environments (Premium): only the release group may deploy, and you can require approvals on top.

## 3. Roll back only EC2 from the Environments page

Open the Environments page, pick `production/ec2` and click Rollback. GitLab reruns the `v41` deploy job with the old artifact and builds nothing. Kubernetes stays on `v42`.

## Follow-up questions

- **DB migrations?** Run them once, before both targets, and keep them backward compatible since the targets may run two versions at once.
- **Why not build per target?** Two builds can produce two different things.
- **Trap:** With one deploy job for both targets, a failure on EC2 means rolling back a healthy Kubernetes too. See [needs, rules and protected environments](https://steelreed.com/en/interview/devops/gitlab-ci-needs-dag-rules/).
