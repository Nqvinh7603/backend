---
title: "DevOps & Cloud"
description: "Git, server Linux, Docker, Kubernetes, AWS, CI/CD, chiến lược deploy, twelve-factor, reverse proxy và logging tập trung."
order: 160
concise: true
subtopics:
  - id: git
    title: "Git"
    description: "Commit và branch bên trong, quy trình nhánh tính năng, pull, conflict, merge, rebase, hoàn tác và chiến lược nhánh."
  - id: linux-server
    title: "Server Linux"
    description: "User và quyền, chạy app bằng systemd, gỡ đĩa đầy, load cao, port bị chiếm, cron và timer, script Bash an toàn, khoá SSH và firewall."
  - id: docker
    title: "Docker"
    description: "Container, image, lệnh hằng ngày, Dockerfile, network, port, volume, Compose."
  - id: proxy
    title: "Proxy và Nginx"
    description: "Reverse proxy, vì sao đặt Nginx trước Spring Boot, HTTPS với Let's Encrypt hoặc Caddy."
  - id: kubernetes
    title: "Kubernetes"
    description: "Pod, Service, ConfigMap và Secret, Ingress, probe, DNS, rolling update, requests/limits, HPA, RBAC, Helm, pod bị OOMKilled và StatefulSet."
  - id: observability
    title: "Log, metric và trace"
    description: "Log level, traceId, distributed tracing, Prometheus và SLO, log tập trung, OpenTelemetry và gỡ API chậm."
  - id: delivery
    title: "CI/CD và deploy"
    description: "Pipeline, chặn PR làm hỏng build, secret lọt vào repo, 12-factor, GitLab CI, GitHub Actions, Jenkins, canary, GitOps, blue-green trên một VPS, deploy không downtime và migration."
  - id: aws
    title: "AWS cơ bản"
    description: "IAM, VPC, AWS CLI, EC2 với Auto Scaling và Load Balancer, S3 (cả bucket file tạm), RDS."
  - id: aws-ops
    title: "Chạy app trên AWS"
    description: "ECS, EKS hay Lambda, SQS và SNS, CloudWatch, high availability, chi phí, deploy Spring Boot, đổi cỡ EC2, chuyển server bằng Route 53, load test bằng k6."
  - id: aws-deep
    title: "AWS chuyên sâu"
    description: "Session Manager thay bastion, ALB, NLB hay API Gateway, chính sách Auto Scaling, CloudFront, KMS, STS và OIDC, IAM quyết định quyền thế nào, disaster recovery."
  - id: iac
    title: "Terraform và IaC"
    description: "State và plan, Ansible, remote state và lock, count và for_each, module, môi trường, drift và refactor, Terraform trong CI, chọn công cụ IaC."
  - id: net-debug
    title: "Gỡ lỗi mạng và TLS"
    description: "DNS trả IP cũ, chứng chỉ TLS lỗi, website không vào được: gỡ từng lớp bằng dig, curl, ss, openssl."
  - id: db-ops
    title: "Vận hành database"
    description: "User database theo least privilege, MySQL và PostgreSQL nhìn từ vận hành, backup 3-2-1 và restore thử, pg_dump, pg_basebackup và PITR."
---
