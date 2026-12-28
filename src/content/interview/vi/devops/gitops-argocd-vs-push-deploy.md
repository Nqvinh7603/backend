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

Với GitOps, trạng thái mong muốn của cluster nằm trong Git. Argo CD chạy trong cluster, kéo Git về và sửa cluster cho khớp. Kiểu đẩy thì CI giữ quyền vào cluster, không biết ai sửa tay.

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

## 1. Argo CD self-heal sửa drift như thế nào

Git ghi `replicas: 3`, có người gõ `kubectl scale` lên 10. API server vẫn nhận lệnh, pod tăng. Argo CD thấy cluster lệch với Git (drift), có bật self-heal thì nó đưa về 3. Nó không ghi ngược vào Git, nên muốn giữ 10 thì sửa trong Git.

Với pipeline chạy `kubectl apply`, con số 10 nằm đó tới lần deploy sau mà không ai được báo.

## 2. Luồng deploy image mới với GitOps

1. CI build image, gắn tag là git SHA.
2. CI sửa tag trong repo config riêng, với production thì mở PR. Argo CD Image Updater làm thay được bước này.
3. PR được merge, Argo CD thấy commit mới và rollout.

CI chỉ cần quyền ghi vào repo config, không giữ kubeconfig của production. Deploy hỏng thì `git revert` commit đó. Chỉ một, hai service thì kiểu đẩy vẫn ổn; nhiều hơn mới đáng dựng Argo CD.

## 3. Secret, migration và thông báo khi chuyển sang GitOps

- Secret không để thẳng trong Git: dùng External Secrets hoặc Sealed Secrets.
- Migration database chạy bằng một Job có hook `PreSync`.
- Job CI xong trước khi rollout xong, nên cần thông báo từ Argo CD.

## Câu hỏi nối tiếp

- **Argo CD hay Flux?** Cùng ý tưởng. Argo CD có sẵn giao diện web, Flux nhẹ hơn và chủ yếu dùng qua CLI.
- **Có HPA thì sao?** Bỏ `replicas` khỏi manifest trong Git (hoặc dùng `ignoreDifferences`), không thì Argo CD và HPA giành nhau số pod.
- **Bẫy:** Đang sự cố mà sửa nóng bằng `kubectl` rồi định commit sau. Self-heal mặc định sửa lại trong vài giây.
