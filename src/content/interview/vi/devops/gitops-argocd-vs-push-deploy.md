---
status: hidden
title: "GitOps là gì? Argo CD (kéo về) khác pipeline tự `kubectl apply` (đẩy lên) thế nào?"
level: mid
access: pro
order: 1140
subtopic: gitops-helm
tags: [gitops, argo-cd, kubernetes, ci-cd]
posts: [gitops-va-argo-cd, ci-cd-pipeline-cho-backend]
related: [github-actions-spring-boot-pipeline, helm-charts-values-per-env, kubernetes-rolling-update-rollback]
quiz:
  question: "Cluster dùng Argo CD có self-heal. Một người sửa replicas bằng `kubectl scale` từ 3 lên 10. Chuyện gì xảy ra?"
  options:
    - "Argo CD đưa replicas về đúng giá trị trong Git"
    - "Giữ 10 pod vì thay đổi mới nhất luôn thắng"
    - "Argo CD tự commit số 10 vào Git để khớp cluster"
    - "Lệnh `kubectl scale` bị chặn, không bao giờ chạy được"
  answer: 0
  why: "Với GitOps, Git là nguồn sự thật; Argo CD thấy lệch (drift) và đồng bộ lại theo Git. Muốn đổi lâu dài thì sửa Git; nó không tự ghi ngược thay đổi tay vào Git."
  wrong:
    - "Với self-heal, Git mới là nguồn sự thật; thay đổi tay trên cluster bị coi là drift và bị sửa lại."
    - "Argo CD chỉ đọc Git để sửa cluster, không ghi ngược thay đổi tay vào Git."
    - "Argo CD không chặn API server: lệnh vẫn chạy, có 10 pod một lúc rồi bị đưa về 3."
---

## Trả lời ngắn

**GitOps**: trạng thái cluster nằm trong **Git**; agent trong cluster (**Argo CD**) liên tục **kéo** Git về, sửa cluster cho khớp. Kiểu đẩy thì CI giữ quyền admin cluster và **không thấy** ai sửa tay.

```mermaid
flowchart TD
  CI["CI: build image SHA"] --> G["Commit tag mới<br/>vào repo config"]
  G --> A["Argo CD trong cluster<br/>so Git với cluster"]
  A -->|"lệch"| K["Đồng bộ cluster"]
  K --> A
```

**3 ý phải nói:**

1. Git là nguồn sự thật.
2. CI không cần quyền vào cluster.
3. Rollback là `git revert`.

## 1. Kéo và đẩy khác gì?

Giống máy điều hoà: bạn đặt 25 độ, máy tự đo và chỉnh mãi; không phải ai đó bật quạt một lần rồi đi.

| | Đẩy (CI chạy `kubectl`) | Kéo (Argo CD) |
| --- | --- | --- |
| Quyền cluster | nằm trong CI | chỉ agent trong cluster |
| Ai sửa tay | không ai biết | thấy lệch, sửa lại |
| Rollback | chạy lại job cũ | `git revert` |
| Hợp với | 1–2 service, đơn giản | nhiều service, nhiều cluster |

## 2. Luồng deploy thường gặp?

1. CI build image, tag git SHA.
2. CI (hoặc Argo CD Image Updater) sửa tag trong **repo config** riêng, mở PR cho production.
3. Merge xong, Argo CD thấy commit mới và rollout.

## 3. Có gì phải để ý?

- Secret không để thẳng trong Git: dùng External Secrets hoặc Sealed Secrets.
- Migration database vẫn cần chỗ chạy: Job với hook `PreSync`.
- Báo deploy xong cho người: thông báo của Argo CD, không còn log của job CI.

## Câu hỏi nối tiếp

- **Argo CD hay Flux?** Argo CD có giao diện web; Flux nhẹ, thuần CLI. Cùng ý tưởng.
- **Canary với GitOps?** Thêm Argo Rollouts.
- **Có HPA thì sao?** Bỏ `replicas` khỏi manifest trong Git (hoặc `ignoreDifferences`), không thì Argo CD và HPA giành nhau số pod.
- **Bẫy:** "Sửa nóng bằng `kubectl` rồi tính sau." Self-heal sửa lại gần như ngay (mặc định vài giây), không chờ chu kỳ quét Git 3 phút.
