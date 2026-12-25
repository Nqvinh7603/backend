---
title: "DevOps & Cloud"
description: "Git, server Linux, Docker, Kubernetes, AWS, Terraform, CI/CD với GitHub Actions, GitLab CI, Jenkins, GitOps với Helm và Argo CD, Prometheus, SRE và chiến lược deploy."
order: 160
concise: true
subtopics:
  - id: git
    title: "Git"
    description: "Commit và branch bên trong, quy trình nhánh tính năng, pull, conflict, merge, rebase, hoàn tác và chiến lược nhánh."
  - id: linux-server
    tier: extended
    title: "Server Linux"
    description: "User và quyền, chạy app bằng systemd, gỡ đĩa đầy, load cao, port bị chiếm, cron và timer, script Bash an toàn, khoá SSH và firewall, Windows Server khác Linux thế nào."
  - id: docker
    title: "Docker"
    description: "Container, image, lệnh hằng ngày, Dockerfile, network, port, volume, Compose."
  - id: proxy
    title: "Proxy và Nginx"
    description: "Reverse proxy, vì sao đặt Nginx trước Spring Boot, HTTPS với Let's Encrypt hoặc Caddy."
  - id: kubernetes
    tier: extended
    title: "Kubernetes"
    description: "Pod, Service, ConfigMap và Secret, Ingress, probe, DNS, rolling update, requests/limits, HPA, RBAC và StatefulSet."
  - id: k8s-ops
    tier: extended
    title: "Vận hành Kubernetes"
    description: "Pod kẹt Pending hay CrashLoopBackOff, taint và affinity, PodDisruptionBudget khi drain node, NetworkPolicy, pod Java bị OOMKilled."
  - id: observability
    tier: extended
    title: "Log, metric và trace"
    description: "Log level, traceId, distributed tracing, Loki, log tập trung và EFK, Tempo, OpenTelemetry và gỡ API chậm."
  - id: sre
    tier: extended
    title: "Prometheus, cảnh báo và SRE"
    description: "RED và USE, viết runbook, Prometheus kéo metric và cardinality, PromQL rate và p99, Grafana và SLO, Alertmanager, silence và Karma, trực on-call, error budget."
  - id: delivery
    title: "CI/CD và deploy"
    description: "Pipeline, chặn PR làm hỏng build, secret lọt vào repo, 12-factor, GitHub Actions, merge queue, quét bảo mật trong CI, canary, blue-green trên một VPS, deploy không downtime và migration."
  - id: ci-servers
    tier: extended
    title: "Jenkins và GitLab CI"
    description: "Cache và artifacts, pipeline GitLab CI, needs và rules, runner và executor, Jenkinsfile, agent trên Kubernetes, shared library, so sánh công cụ, chuyển khỏi Jenkins, deploy lên cả Kubernetes và EC2."
  - id: gitops-helm
    tier: extended
    title: "GitOps và Helm"
    description: "Helm chart và values, Helm hay Kustomize, helm upgrade an toàn, Argo CD, App of Apps và sync wave, prune, drift và secret, canary tự động với Argo Rollouts."
  - id: aws
    tier: extended
    title: "AWS cơ bản"
    description: "IAM, VPC, chia CIDR, ổ EBS, AWS CLI, EC2 với Auto Scaling và Load Balancer, S3 (cả bucket file tạm), RDS."
  - id: aws-ops
    tier: extended
    title: "Chạy app trên AWS"
    description: "ECS, EKS hay Lambda, SQS và SNS, CloudWatch, high availability, chi phí, deploy Spring Boot, đổi cỡ EC2 và instance refresh, chuyển server bằng Route 53, load test bằng k6."
  - id: aws-deep
    tier: extended
    title: "AWS chuyên sâu"
    description: "Session Manager thay bastion, ALB, NLB hay API Gateway, IP client sau load balancer, chính sách Auto Scaling, CloudFront, WAF, VPN, KMS, STS và OIDC, IAM quyết định quyền thế nào, disaster recovery."
  - id: iac
    tier: extended
    title: "Terraform và IaC"
    description: "State và plan, Ansible (role, Vault), Rundeck, remote state và lock, count và for_each, module, môi trường, drift và refactor, Terraform trong CI, chọn công cụ IaC."
  - id: net-debug
    tier: extended
    title: "Gỡ lỗi mạng và TLS"
    description: "DNS trả IP cũ, chứng chỉ TLS lỗi, website không vào được: gỡ từng lớp bằng dig, curl, ss, openssl."
  - id: db-ops
    tier: extended
    title: "Vận hành database"
    description: "User database theo least privilege, MySQL và PostgreSQL nhìn từ vận hành, backup 3-2-1 và restore thử, pg_dump, pg_basebackup và PITR."
---
