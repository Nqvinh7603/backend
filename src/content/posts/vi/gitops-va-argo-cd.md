---
title: "GitOps và Argo CD trong 10 phút"
description: "GitOps là gì, vì sao kiểu kéo (Argo CD trong cluster đọc Git) an toàn hơn kiểu đẩy (CI tự chạy kubectl), luồng deploy Spring Boot từ git SHA tới production, rollback bằng git revert, và những chỗ hay vấp: secret, migration, sửa tay bị self-heal xoá."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [gitops, argo-cd, kubernetes, ci-cd]
---

:::summary
```mermaid
flowchart TD
  A["App repo: push code"] --> CI["CI: test, build image SHA"]
  CI --> C["Config repo: đổi tag"]
  C --> AR["Argo CD trong cluster"]
  AR -->|"so Git với cluster, sửa lệch"| K["Cluster"]
```

- **GitOps**: trạng thái mong muốn của cluster nằm trong Git; Git là nguồn sự thật.
- **Argo CD** chạy trong cluster, liên tục kéo Git về và sửa cluster cho khớp.
- CI chỉ build image và sửa tag trong repo config; CI **không cần** quyền vào cluster.
- Rollback là `git revert`; ai sửa tay bằng `kubectl` sẽ bị self-heal xoá.
- Secret không để thẳng trong Git; migration chạy bằng Job hook.

**Đọc tiếp nếu:** pipeline của bạn đang giữ kubeconfig admin để chạy `kubectl apply`.
:::

## 1. Vấn đề

Đêm thứ sáu, một người `kubectl edit` tăng memory cho pod để chữa cháy. Thứ hai, pipeline deploy lại YAML cũ, pod OOMKilled lại. Không ai biết cluster đang chạy gì, vì sự thật nằm ở 3 chỗ: Git, CI và đầu người trực.

## 2. Ý chính

Kiểu **đẩy**: CI build xong tự chạy `kubectl apply`, nên CI giữ chìa khoá cluster và deploy xong là quên. Kiểu **kéo** (GitOps) giống máy điều hoà: bạn đặt nhiệt độ trong Git, **Argo CD** trong cluster đo và chỉnh mãi cho tới khi khớp. Sửa tay là "lệch" (drift), bị đưa về đúng Git.

| | Đẩy (CI chạy `kubectl`) | Kéo (Argo CD) |
| --- | --- | --- |
| Chìa khoá cluster | nằm trong CI | chỉ agent trong cluster |
| Sửa tay | không ai biết | thấy lệch, sửa lại |
| Rollback | chạy lại job cũ | `git revert` |
| Lịch sử deploy | log của CI | lịch sử commit |

### 2.1 Luồng deploy trông thế nào?

1. Push code: CI test, build image, tag bằng **git SHA**.
2. CI sửa tag trong **repo config** (Helm values hoặc Kustomize), staging tự merge, production mở PR.
3. Merge PR: Argo CD thấy commit mới, rollout. Hỏng thì revert PR.

### 2.2 Khi nào đáng dùng?

| Dùng khi | Không dùng khi |
| --- | --- |
| nhiều service, nhiều môi trường hoặc nhiều cluster | 1–2 service, một môi trường |
| cần biết chắc cluster đang chạy gì, audit | team chưa quen Kubernetes |
| không muốn CI giữ quyền admin cluster | không chạy Kubernetes (ECS, VM) |

### 2.3 Chỗ nào hay vấp?

- **`argocd app rollback` bị từ chối**: lệnh này không chạy khi đang bật sync tự động, vì Argo CD sẽ sync ngược về Git ngay. Hãy revert commit.
- **Revert không hoàn tác migration**: Git đưa manifest về cũ, không đưa database về cũ. Giữ migration tương thích ngược để image trước vẫn chạy được.
- **Commit sai xoá rất nhanh**: có `prune: true` và self-heal thì bỏ một file khỏi Git là object biến khỏi cluster trong vài phút. Khoá `main`, review diff đã render, và đánh dấu thứ không bao giờ được prune.

## 3. Cấu hình mẫu

Một `Application` của Argo CD: đọc thư mục nào trong repo nào, đồng bộ vào namespace nào.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: order-prod, namespace: argocd }
spec:
  project: default
  source:
    repoURL: https://github.com/shop/deploy-config
    path: order/overlays/prod          # Kustomize overlay cho prod
    targetRevision: main
  destination:
    server: https://kubernetes.default.svc
    namespace: shop
  syncPolicy:
    automated:
      prune: true                      # xoá object đã bị xoá khỏi Git
      selfHeal: true                   # sửa tay sẽ bị đưa về Git
```

Ngôn ngữ khác: không liên quan; app Java, Go hay Node.js đều chỉ là một image tag trong repo config.

## 4. Làm việc với AI

**Giao cho AI:** viết `Application`, overlay Kustomize cho từng môi trường, bước CI sửa tag.

**Tự kiểm:**

- [ ] CI không còn kubeconfig hay token admin cluster.
- [ ] Repo config không chứa Secret thô (dùng External Secrets, Sealed Secrets).
- [ ] Production đổi qua PR có người duyệt, không push thẳng `main`.
- [ ] Migration chạy bằng Job có hook `PreSync`, không chạy trong lúc app khởi động ở mọi pod.

## 5. Bài tập

### Bài 1: chữa cháy bị xoá

Pod production thiếu memory. Bạn chạy `kubectl set resources` tăng limit, vài giây sau pod lại về limit cũ và OOMKilled. AI đề xuất "tắt selfHeal cho tiện". Bạn làm gì?

::::deep[Lời giải Bài 1]
- Không tắt selfHeal: đó chính là thứ giữ cluster khớp Git.
- Sửa limit trong repo config, mở PR khẩn, merge; Argo CD rollout trong 1–3 phút.
- Cần nhanh hơn nữa thì tạm dừng auto-sync của riêng Application đó, sửa tay, rồi đưa thay đổi vào Git và bật lại ngay; ghi lại trong postmortem.
::::

## Tóm tắt

- Git là nguồn sự thật; Argo CD kéo về và sửa cluster cho khớp.
- CI build image tag git SHA, rồi chỉ sửa tag trong repo config.
- CI không giữ quyền vào cluster.
- Rollback bằng `git revert`; sửa tay bị self-heal xoá.
- Secret và migration cần cách riêng, không để thẳng trong Git.

Đọc thêm: [CI/CD cho backend Spring Boot](/posts/ci-cd-pipeline-cho-backend).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "Git is the single source of truth for the cluster." |
| drift | /drɪft/ | lệch giữa thực tế và khai báo | "Argo CD detects drift and syncs it back." |
| pull-based | /pʊl beɪst/ | kiểu kéo | "Pull-based deploys keep cluster credentials out of CI." |
| self-heal | /self hiːl/ | tự sửa về đúng khai báo | "Self-heal reverted the manual kubectl edit." |
| prune | /pruːn/ | xoá object thừa | "With prune enabled, deleting a file in Git deletes the object." |
| promote | /prəˈmoʊt/ | đưa bản đã kiểm lên môi trường sau | "We promote the same image tag from staging to production." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
