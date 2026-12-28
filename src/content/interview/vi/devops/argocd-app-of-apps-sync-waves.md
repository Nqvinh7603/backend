---
title: "Argo CD quản lý hàng chục app thế nào? App of Apps, ApplicationSet và sync wave là gì?"
level: senior
access: pro
order: 1150
subtopic: gitops-helm
tags: [gitops, argo-cd, kubernetes]
posts: [gitops-va-argo-cd]
related: [gitops-argocd-vs-push-deploy, argo-rollouts-canary-analysis, helm-vs-kustomize]
quiz:
  question: "Argo CD deploy cùng lúc Secret (External Secrets), Job migration và Deployment. Deployment hay lỗi vì Secret chưa có. Sửa thế nào?"
  options:
    - "Thêm `sleep 60` vào lệnh khởi động container"
    - "Gắn annotation `argocd.argoproj.io/sync-wave`: Secret -1, Job 0, Deployment 1"
    - "Tắt auto-sync, deploy tay theo thứ tự"
    - "Gộp tất cả vào một file YAML"
  answer: 1
  why: "Sync wave cho Argo CD thứ tự: xong và healthy wave nhỏ rồi mới sang wave lớn hơn. Migration cũng có thể dùng hook PreSync."
  wrong:
    - "Chờ cứng 60 giây chỉ là đoán: Secret về trễ hơn thì vẫn lỗi, về sớm thì mỗi lần khởi động chờ thừa gần một phút."
    - "Chạy được, nhưng thứ tự nằm trong đầu người chứ không nằm trong Git, và mất luôn auto-sync."
    - "Argo CD không xếp thứ tự theo file; gộp lại thì Secret do External Secrets tạo vẫn có thể về sau Deployment."
---

## Trả lời ngắn

App of Apps là một Application gốc quản lý các Application con. ApplicationSet sinh Application từ một mẫu. Sync wave đặt thứ tự trong một lần sync.

| Công cụ | Giải quyết |
|---|---|
| App of Apps | dựng cả cluster từ một app gốc |
| ApplicationSet | một mẫu cho N môi trường, cluster |
| Sync wave | Secret, CRD trước, app sau |
| Hook PreSync | migration trước khi đổi app |
| AppProject | giới hạn repo, namespace của mỗi team |

**3 ý phải nói:**

1. App gốc quản lý app con.
2. ApplicationSet tránh copy YAML.
3. Wave và hook cho thứ tự.

## 1. ApplicationSet sinh Application từ thư mục Git

Merge thư mục `apps/prod/payment` vào `main`, ApplicationSet dưới đây sẽ sinh Application `payment-prod` và deploy vào namespace `payment`.

```yaml
kind: ApplicationSet
metadata: { name: services }
spec:
  generators:
    - git:
        repoURL: https://git.example.com/platform/deploy.git
        revision: main
        directories: [{ path: apps/prod/* }]
  template:
    metadata: { name: '{{path.basename}}-prod' }
    spec:
      project: prod
      source: { repoURL: https://git.example.com/platform/deploy.git, targetRevision: main, path: '{{path}}' }
      destination: { server: https://kubernetes.default.svc, namespace: '{{path.basename}}' }
      syncPolicy: { automated: { prune: true, selfHeal: true } }
```

Cách này hợp khi các app có cấu trúc giống nhau. Dựng cluster với cert-manager, monitoring, ingress, mỗi thứ cấu hình một kiểu, thì App of Apps dễ đọc hơn.

## 2. Sync wave tạo Secret trước Deployment

External Secrets chưa tạo xong Secret mà Deployment đã chạy thì pod lỗi. Gắn annotation `argocd.argoproj.io/sync-wave`: Secret `-1`, Job migration `0`, Deployment `1`. Wave trước healthy thì wave sau mới chạy, nên health check sai là sync kẹt.

Hook PreSync chạy trước mọi wave, kể cả `-1`. Migration cần Secret kia thì để ở wave.

Giữa các app con, wave mặc định không chờ nhau: từ Argo CD 1.8, kiểu `Application` không có sẵn health check, phải tự bật lại.

## 3. Phân quyền nhiều team bằng AppProject

Mỗi team một AppProject để không deploy nhầm sang namespace của team khác. PR vào repo cấu hình phải review như code, vì merge là deploy.

## Câu hỏi nối tiếp

- **App of Apps hay ApplicationSet?** App of Apps cho nhiều app khác nhau; ApplicationSet cho một mẫu nhân ra nhiều nơi.
- **GitOps cơ bản?** Xem [GitOps: Argo CD khác pipeline push](https://steelreed.com/interview/devops/gitops-argocd-vs-push-deploy/).
- **Bẫy:** Đổi tên thư mục mà quên sửa generator, ApplicationSet không thấy app nào và xoá hết app con. Chặn bằng `syncPolicy.applicationsSync: create-update` (không xoá Application) hoặc `preserveResourcesOnDeletion: true` (giữ workload).
