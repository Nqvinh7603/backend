---
title: "DevOps & Cloud"
description: "Git, Docker, Kubernetes, AWS, CI/CD, deployment strategies, twelve-factor, reverse proxies and centralized logging."
order: 160
concise: true
subtopics:
  - id: git
    title: "Git"
    description: "Commits and branches inside, the feature-branch flow, pull, conflicts, merge, rebase, undo, branching strategy."
  - id: docker
    title: "Docker"
    description: "Containers, images, daily commands, Dockerfiles, networks, ports, volumes, Compose."
  - id: proxy
    title: "Proxies and Nginx"
    description: "Reverse proxies and why Nginx sits in front of Spring Boot."
  - id: kubernetes
    title: "Kubernetes"
    description: "Pods, Services, ConfigMaps and Secrets, Ingress, probes, DNS, rolling updates, requests/limits, HPA, RBAC, Helm, OOMKilled pods and StatefulSets."
  - id: observability
    title: "Logs, metrics and traces"
    description: "Log levels, trace IDs, distributed tracing, Prometheus and SLOs, central logging, OpenTelemetry, slow APIs."
  - id: delivery
    title: "CI/CD and deployment"
    description: "Pipelines, blocking broken PRs, secrets leaked to the repo, 12-factor, GitHub Actions, canary, GitOps, zero-downtime deploys and migrations."
  - id: aws
    title: "AWS basics"
    description: "IAM, VPC, EC2 with Auto Scaling and a load balancer, S3, RDS."
  - id: aws-ops
    title: "Running apps on AWS"
    description: "ECS vs EKS vs Lambda, SQS and SNS, CloudWatch, Terraform, high availability, cost, deploying Spring Boot."
  - id: aws-deep
    title: "AWS in depth"
    description: "Session Manager instead of a bastion, ALB vs NLB vs API Gateway, Auto Scaling policies, CloudFront, KMS, STS and OIDC, how IAM evaluates access, disaster recovery."
  - id: iac
    title: "Terraform in depth"
    description: "Remote state and locking, count vs for_each, modules, environments, drift and refactoring, Terraform in CI, choosing an IaC tool."
---
