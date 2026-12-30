---
title: "GitOps và Argo CD trong 10 phút"
description: "Đêm thứ sáu có người tăng memory bằng kubectl edit, sáng thứ hai pipeline deploy đè lại và pod chết tiếp. Argo CD sửa chuyện này ra sao, một lần deploy và rollback trông thế nào, và ba chỗ hay vấp khi mới dùng."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [gitops, argo-cd, kubernetes, ci-cd]
---

:::summary
Với GitOps, cái gì chạy trên cluster đều được ghi trong một repo Git, và Argo CD ngồi trong cluster liên tục kéo repo đó về để sửa cho khớp. CI chỉ build image rồi đổi tag trong repo, không cần chìa khoá vào cluster. Muốn quay lại bản cũ thì revert commit, riêng database thì Git không quay lại giúp bạn được.
:::

Đêm thứ sáu, pod chết vì thiếu bộ nhớ. Người trực gõ `kubectl edit`, tăng memory, mọi thứ chạy lại. Sáng thứ hai có người deploy một thay đổi nhỏ. Pipeline áp file YAML cũ trong Git lên, memory về số cũ, pod lại `OOMKilled`.

## Argo CD kéo repo Git về và sửa cluster cho khớp

**Với GitOps, repo Git ghi cluster phải chạy gì. Argo CD nằm trong cluster, cứ vài phút kéo repo về so và sửa chỗ lệch.**

| | CI chạy `kubectl apply` | GitOps với Argo CD |
| --- | --- | --- |
| Kubeconfig | CI phải giữ | CI không cần |
| Áp cấu hình | Một lần | So lại liên tục |
| Sửa tay bằng `kubectl` | CI không biết | Bật `selfHeal` thì bị đưa về như Git sau vài giây |

Với đêm thứ sáu kia, người trực phải sửa số memory trong repo. Đổi lại, sáng thứ hai thay đổi đó vẫn còn và ai cũng thấy ai đã sửa gì.

## Các bước deploy từ push code tới Argo CD

**CI chỉ build image và đổi một dòng tag trong repo cấu hình. Việc thay pod là của Argo CD.**

```mermaid
flowchart TD
  A["App repo: push code"] --> CI["CI: test, build image SHA"]
  CI --> C["Config repo: đổi tag"]
  C --> AR["Argo CD trong cluster"]
  AR -->|"so Git với cluster, sửa lệch"| K["Cluster"]
```

1. Bạn push code. CI chạy test, build image và gắn tag bằng git SHA.
2. CI sửa dòng tag trong repo cấu hình, một repo riêng chứa Helm values hoặc Kustomize. Staging thì tự merge, production thì mở pull request cho người duyệt.
3. Argo CD thấy commit mới và thay pod.

Argo CD biết phải theo dõi repo nào nhờ một object tên `Application`:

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

Giờ hãy xoá kubeconfig khỏi CI. Mình thấy đây là lợi ích lớn nhất, vì CI chạy nhiều action do người lạ viết. CI bị lộ thì kẻ tấn công cũng không lấy được kubeconfig.

## Rollback bằng git revert khi bật đồng bộ tự động

**Muốn rollback, revert commit đổi tag trong repo cấu hình. Git đưa được image về bản cũ, còn database thì không.**

Khi bật đồng bộ tự động, `argocd app rollback` bị chặn vì vô ích: lượt so sau lại kéo cluster về đúng như Git.

- Mỗi migration phải để image liền trước vẫn chạy được. Xoá cột thì để dành cho lần deploy sau, nếu không image cũ chạy lên sẽ lỗi ngay.
- Chạy migration bằng một Job có hook `PreSync`, để nó xong trước khi pod mới lên.

## Rủi ro của prune: true và cách giữ secret ngoài Git

**`prune: true` xoá khỏi cluster mọi thứ không còn trong Git. Lỡ tay bỏ một file thì vài phút sau service đó biến mất.**

- Khoá nhánh `main`, cho CI in ra phần YAML thay đổi ngay trong pull request.
- Thứ không bao giờ được tự xoá, như ổ đĩa của database, thì gắn annotation `argocd.argoproj.io/sync-options: Prune=false`.
- Không ghi mật khẩu vào repo. Dùng External Secrets để Git chỉ giữ tên của secret, giá trị thật lấy từ Vault hay AWS Secrets Manager.

## Khi nào chưa cần dùng Argo CD

**Một hai service trên một môi trường thì `kubectl apply` trong CI vẫn đủ. Thêm Argo CD là thêm một thứ phải nâng cấp và trông chừng.**

Argo CD chỉ deploy lên Kubernetes. Nó bắt đầu có ích khi có nhiều service, vài môi trường, và không ai trả lời ngay được production đang chạy bản nào. Phần pipeline phía trước nó có ở [bài CI/CD](https://steelreed.com/posts/ci-cd-pipeline-cho-backend/).

## Bài tập

### Bài 1: selfHeal ghi đè limit sửa bằng kubectl

Pod production thiếu memory. Bạn chạy `kubectl set resources` để tăng limit, vài giây sau limit về số cũ và pod lại `OOMKilled`. AI đề xuất "tắt selfHeal cho tiện". Bạn làm gì?

::::deep[Lời giải Bài 1]
Giữ `selfHeal` bật. Tắt nó thì lần deploy sau lại ghi đè số bạn sửa tay, giống chuyện ở đầu bài.

Sửa limit trong repo cấu hình, mở pull request khẩn, merge. Argo CD áp trong khoảng 1 tới 3 phút, cần nhanh hơn thì bấm Sync.

Nếu chừng đó vẫn lâu quá, tạm dừng đồng bộ tự động của riêng `Application` này, sửa tay, rồi đưa thay đổi vào Git và bật lại ngay. Ghi việc này vào postmortem, vì bước hay bị quên nhất là bật lại.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| source of truth | /sɔːrs əv truːθ/ | nguồn sự thật | "Git is the single source of truth for the cluster." |
| drift | /drɪft/ | lệch giữa thực tế và khai báo | "Argo CD detects drift and syncs it back." |
| pull-based | /pʊl beɪst/ | kiểu kéo | "Pull-based deploys keep cluster credentials out of CI." |
| self-heal | /self hiːl/ | tự sửa về đúng khai báo | "Self-heal reverted the manual kubectl edit." |
| prune | /pruːn/ | xoá object thừa | "With prune enabled, deleting a file in Git deletes the object." |
| promote | /prəˈmoʊt/ | đưa bản đã kiểm lên môi trường sau | "We promote the same image tag from staging to production." |
