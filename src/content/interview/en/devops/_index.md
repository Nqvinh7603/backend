---
title: "DevOps & Cloud"
description: "Git, Linux servers, Docker, Kubernetes, AWS, Terraform, CI/CD with GitHub Actions, GitLab CI and Jenkins, GitOps with Helm and Argo CD, Prometheus, SRE and deployment strategies."
order: 160
concise: true
subtopics:
  - id: git
    title: "Git"
    description: "Commits and branches inside, the feature-branch flow, pull, conflicts, merge, rebase, undo, branching strategy."
  - id: linux-server
    tier: extended
    title: "Linux servers"
    description: "Users and permissions, running apps with systemd, full disks, high load, busy ports, cron and timers, safe Bash scripts, locking down SSH and the firewall, how Windows Server differs."
  - id: docker
    title: "Docker"
    description: "Containers, images, daily commands, Dockerfiles, networks, ports, volumes, Compose."
  - id: proxy
    title: "Proxies and Nginx"
    description: "Reverse proxies, why Nginx sits in front of Spring Boot, HTTPS with Let's Encrypt or Caddy."
  - id: kubernetes
    tier: extended
    title: "Kubernetes"
    description: "Pods, Services, ConfigMaps and Secrets, Ingress, probes, DNS, rolling updates, requests/limits, HPA, RBAC and StatefulSets."
  - id: k8s-ops
    tier: extended
    title: "Running Kubernetes"
    description: "Pods stuck in Pending or CrashLoopBackOff, taints and affinity, PodDisruptionBudgets when draining nodes, NetworkPolicy, OOMKilled Java pods."
  - id: observability
    tier: extended
    title: "Logs, metrics and traces"
    description: "Log levels, trace IDs, distributed tracing, Loki, central logging and EFK, Tempo, OpenTelemetry, slow APIs."
  - id: sre
    tier: extended
    title: "Prometheus, alerting and SRE"
    description: "RED and USE, writing runbooks, how Prometheus pulls and cardinality, PromQL rate and p99, Grafana and SLOs, Alertmanager, silences and Karma, on-call, error budgets."
  - id: delivery
    title: "CI/CD and deployment"
    description: "Pipelines, blocking broken PRs, secrets leaked to the repo, 12-factor, GitHub Actions, merge queues, security scans in CI, canary, blue-green on one VPS, zero-downtime deploys and migrations."
  - id: ci-servers
    tier: extended
    title: "Jenkins and GitLab CI"
    description: "Cache vs artifacts, GitLab CI pipelines, needs and rules, runners and executors, Jenkinsfiles, agents on Kubernetes, shared libraries, comparing tools, leaving Jenkins, deploying to both Kubernetes and EC2."
  - id: gitops-helm
    tier: extended
    title: "GitOps and Helm"
    description: "Helm charts and values, Helm vs Kustomize, safe helm upgrades, Argo CD, App of Apps and sync waves, prune, drift and secrets, automated canary with Argo Rollouts."
  - id: aws
    tier: extended
    title: "AWS basics"
    description: "IAM, VPC, CIDR sizing, EBS disks, the AWS CLI, EC2 with Auto Scaling and a load balancer, S3 (including a temp-file bucket), RDS."
  - id: aws-ops
    tier: extended
    title: "Running apps on AWS"
    description: "ECS vs EKS vs Lambda, SQS and SNS, CloudWatch, high availability, cost, deploying Spring Boot, resizing EC2 and instance refresh, moving servers with Route 53, load testing with k6."
  - id: aws-deep
    tier: extended
    title: "AWS in depth"
    description: "Session Manager instead of a bastion, ALB vs NLB vs API Gateway, client IPs behind a load balancer, Auto Scaling policies, CloudFront, WAF, VPN, KMS, STS and OIDC, how IAM evaluates access, disaster recovery."
  - id: iac
    tier: extended
    title: "Terraform and IaC"
    description: "State and plan, Ansible (roles, Vault), Rundeck, remote state and locking, count vs for_each, modules, environments, drift and refactoring, Terraform in CI, choosing an IaC tool."
  - id: net-debug
    tier: extended
    title: "Network and TLS debugging"
    description: "DNS returning an old IP, broken TLS certificates, a site that is down: layer by layer with dig, curl, ss, openssl."
  - id: db-ops
    tier: extended
    title: "Running databases"
    description: "Least-privilege database users, MySQL vs PostgreSQL from an operator's view, 3-2-1 backups and restore drills, pg_dump, pg_basebackup and PITR."
---
