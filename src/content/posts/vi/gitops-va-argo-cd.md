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

Đêm thứ sáu, pod chết vì thiếu bộ nhớ. Người trực gõ `kubectl edit`, tăng memory, mọi thứ chạy lại, đi ngủ. Sáng thứ hai có người deploy một thay đổi nhỏ. Pipeline áp file YAML cũ trong Git lên, memory về số cũ, pod lại `OOMKilled`.

Từng người đều làm đúng việc của mình. Vấn đề là muốn biết cluster đang chạy cấu hình nào thì phải xem Git, xem log của CI, rồi hỏi thêm người trực đêm đó.

## Argo CD kéo repo Git về và sửa cluster cho khớp

Cách phổ biến là CI build xong thì tự chạy `kubectl apply`. CI phải giữ kubeconfig để vào cluster, và nó chỉ áp file một lần. Sau đó ai sửa gì trên cluster thì CI không biết.

GitOps làm theo chiều ngược lại. Một repo Git ghi cluster phải có những object nào, cấu hình ra sao. Argo CD chạy bên trong cluster, cứ vài phút kéo repo về so một lần. Lệch chỗ nào thì sửa cluster cho khớp chỗ đó. Bật `selfHeal` thì cả những sửa tay bằng `kubectl` cũng bị đưa về như trong Git, chỉ sau vài giây.

Áp vào đêm thứ sáu kia, lệnh `kubectl edit` sẽ không giữ được lâu. Người trực phải sửa số memory trong repo. Lúc nửa đêm thì hơi bực, nhưng sáng thứ hai thay đổi đó vẫn còn, và ai cũng thấy ai đã sửa gì.

## Các bước deploy từ push code tới Argo CD

```mermaid
flowchart TD
  A["App repo: push code"] --> CI["CI: test, build image SHA"]
  CI --> C["Config repo: đổi tag"]
  C --> AR["Argo CD trong cluster"]
  AR -->|"so Git với cluster, sửa lệch"| K["Cluster"]
```

Bạn push code. CI chạy test, build image và gắn tag bằng git SHA. Sau đó nó sửa đúng một dòng tag trong repo cấu hình, một repo riêng chứa Helm values hoặc Kustomize. Với staging thì tự merge, với production thì mở pull request cho người duyệt. Merge xong, Argo CD thấy commit mới và thay pod.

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

Tới đây CI không còn cần kubeconfig nữa, hãy xoá nó đi. Mình thấy đây là lợi ích lớn nhất, vì CI chạy nhiều action do người lạ viết. Nếu CI bị lộ, kẻ tấn công cũng không lấy được kubeconfig từ đó.

## Rollback bằng git revert khi bật đồng bộ tự động

Bản mới lỗi, bạn gõ `argocd app rollback` theo một bài hướng dẫn, và Argo CD không cho. Khi đang bật đồng bộ tự động, lệnh này bị chặn vì vô ích: đưa cluster về bản cũ xong thì lượt so sau lại kéo nó lên đúng như Git. Muốn rollback, bạn revert commit đổi tag trong repo cấu hình. Commit revert cũng có người duyệt như mọi thay đổi khác.

Git đưa được image về bản cũ, còn database thì không. Nếu bản mới đã xoá một cột, image cũ chạy lên sẽ lỗi ngay. Vì vậy mỗi migration phải để image liền trước vẫn chạy được, việc xoá cột để dành cho lần deploy sau. Chạy migration bằng một Job có hook `PreSync`, để nó xong trước khi pod mới lên.

## Rủi ro của prune: true và cách giữ secret ngoài Git

`prune: true` nghĩa là thứ gì không còn trong Git thì cũng bị xoá khỏi cluster. Dọn repo mà lỡ tay bỏ một file, vài phút sau service đó biến mất. Khoá nhánh `main`, cho CI in ra phần YAML thay đổi ngay trong pull request, và đánh dấu những thứ không bao giờ được tự xoá, như ổ đĩa của database, bằng annotation `argocd.argoproj.io/sync-options: Prune=false`.

Mật khẩu thì không được ghi vào repo như các cấu hình khác. Dùng External Secrets để Git chỉ giữ tên của secret, giá trị thật lấy từ Vault hay AWS Secrets Manager.

## Khi nào chưa cần dùng Argo CD

Một hai service trên một môi trường thì `kubectl apply` trong CI vẫn đủ, thêm Argo CD là thêm một thứ phải nâng cấp và trông chừng. Argo CD chỉ deploy lên Kubernetes, nên không chạy Kubernetes thì không dùng tới. Nó bắt đầu có ích khi có nhiều service, vài môi trường, và không ai trả lời ngay được production đang chạy bản nào. Phần pipeline phía trước nó có ở [bài CI/CD](https://steelreed.com/posts/ci-cd-pipeline-cho-backend/).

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
