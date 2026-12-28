---
title: "Argo CD: bật self-heal và prune an toàn thế nào, xử lý drift ra sao, và secret trong GitOps chọn Sealed Secrets hay External Secrets?"
level: senior
order: 1160
subtopic: gitops-helm
access: pro
tags: [argo-cd, gitops, kubernetes, secrets, sealed-secrets, external-secrets]
posts: [gitops-va-argo-cd]
related: [gitops-argocd-vs-push-deploy, argocd-app-of-apps-sync-waves, secrets-management-ci-kubernetes, kubernetes-hpa-autoscaling-spring-boot]
quiz:
  question: "App Argo CD bật self-heal. HPA tăng Deployment lên 8 pod lúc cao điểm, nhưng Argo CD liên tục kéo về 3 (giá trị trong Git). Sửa thế nào?"
  options:
    - "Tắt HPA, để Argo CD quản số pod"
    - "Tắt self-heal cho mọi app"
    - "Cho HPA commit số pod vào Git"
    - "Bỏ `replicas` khỏi manifest trong Git, hoặc `ignoreDifferences` cho `/spec/replicas`"
  answer: 3
  why: "Hai bên cùng quản một trường thì liên tục ghi đè nhau. Để HPA sở hữu `replicas`: bỏ trường đó khỏi Git, hoặc khai báo `ignoreDifferences` (kèm `RespectIgnoreDifferences=true`)."
  wrong:
    - "Tắt HPA là mất luôn khả năng tự tăng pod lúc cao điểm, đúng thứ đang cần."
    - "Chỉ một trường bị hai bên ghi đè; tắt self-heal mọi app là bỏ luôn việc sửa drift ở mọi chỗ khác."
    - "HPA không biết ghi vào Git, và mỗi lần scale một commit thì Git thành nhật ký số pod."
---

## Trả lời ngắn

Self-heal kéo cluster về đúng Git khi bị sửa tay (drift). Prune xoá thứ đã bị xoá khỏi Git. Secret không để thô trong Git.

| | Sealed Secrets | External Secrets Operator |
|---|---|---|
| Giá trị nằm ở | Git, mã hoá bằng khoá của cluster | Vault, AWS Secrets Manager |
| Xoay secret | mã hoá lại, commit | đổi trong kho, tự đồng bộ |
| Mất khoá cluster | không giải mã được | không ảnh hưởng |
| Hợp khi | team nhỏ, chưa có kho secret | đã có kho secret, nhiều cluster |

**3 ý phải nói:**

1. Mỗi trường chỉ một chủ: Git hoặc controller.
2. Chặn prune cho tài nguyên quý.
3. Git chỉ chứa secret mã hoá hoặc tham chiếu.

## 1. Self-heal ghi đè thay đổi bằng `kubectl`

Đang sự cố, kỹ sư đổi biến bật một tính năng từ `true` sang `false` ngay trên cluster. Git vẫn ghi `true`, nên self-heal đưa nó về `true`.

Hotfix cũng phải là một commit nhỏ, merge nhanh. Gấp quá thì tạm tắt auto-sync của riêng app đó, commit xong bật lại.

## 2. HPA và self-heal tranh nhau trường `replicas`

HPA tăng lên 8, self-heal lại kéo về 3. Để HPA giữ `replicas`: bỏ trường đó khỏi manifest, hoặc bảo Argo CD bỏ qua nó.

```yaml
syncPolicy:
  automated: { prune: true, selfHeal: true }
  syncOptions: [RespectIgnoreDifferences=true, PruneLast=true]
ignoreDifferences:
  - { group: apps, kind: Deployment, jsonPointers: [/spec/replicas] }
---
# trên PVC: không bao giờ bị prune
metadata:
  annotations: { argocd.argoproj.io/sync-options: Prune=false }
```

## 3. Chặn prune xoá PVC bằng `Prune=false`

Với Argo CD, đổi tên PVC trong Git là xoá cái cũ và tạo cái mới. Có prune thì PVC cũ bị xoá thật, dữ liệu có thể mất theo, nên mới cần `Prune=false`. Trước khi sync, chạy `argocd app diff` xem lệch do người sửa, controller khác hay giá trị mặc định.

## Câu hỏi nối tiếp

- **Sealed Secrets khi có nhiều cluster?** Mỗi cluster một khoá, phải mã hoá riêng từng nơi.
- **Còn SOPS?** Mã hoá file bằng KMS hoặc age, Argo CD giải mã qua plugin.
- **Bẫy:** App cha bật prune mà ai đó xoá nhầm file Application con khỏi Git thì app con bị xoá theo, cả workload nếu có finalizer. Xem [App of Apps và sync wave](https://steelreed.com/interview/devops/argocd-app-of-apps-sync-waves/).
