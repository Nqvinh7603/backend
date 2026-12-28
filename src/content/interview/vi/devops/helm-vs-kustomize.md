---
title: "Helm khác Kustomize thế nào? Khi nào chọn cái nào?"
level: mid
access: pro
order: 1120
subtopic: gitops-helm
tags: [helm, kustomize, kubernetes, gitops]
posts: [kubernetes-cho-backend-dev-phan-2, gitops-va-argo-cd]
related: [helm-charts-values-per-env, helm-upgrade-atomic-hooks, gitops-argocd-vs-push-deploy]
quiz:
  question: "Team có 2 service nội bộ, muốn YAML thuần; staging khác prod ở số replica và image tag. Chọn gì gọn nhất?"
  options:
    - "Kustomize: một base, overlay staging và prod chỉ sửa replica và tag"
    - "Viết Helm chart riêng có 40 biến cho mỗi service"
    - "Copy toàn bộ YAML thành 2 thư mục rồi sửa tay"
    - "Dùng Terraform để sinh YAML"
  answer: 0
  why: "Kustomize vá YAML thuần bằng overlay, không template, có sẵn trong `kubectl apply -k`. Helm hợp khi cần đóng gói chart cho người khác cài, có version và rollback."
  wrong:
    - "Chỉ khác replica và tag mà dựng template 40 biến là quá tay, và chart không còn là YAML thuần."
    - "Hai bản copy sẽ lệch nhau dần: mỗi thay đổi phải sửa hai nơi và dễ sót."
    - "Thêm một công cụ và một state chỉ để ra YAML, trong khi `kubectl apply -k` có sẵn."
---

## Trả lời ngắn

Helm điền `values.yaml` vào template rồi đóng gói thành chart có version, cài và rollback được. Kustomize không có template: một bộ YAML gốc (base), mỗi môi trường một overlay vá, có sẵn trong `kubectl`.

| | Helm | Kustomize |
|---|---|---|
| Cách làm | template + values | base + patch |
| Đóng gói, version | có (chart, OCI registry) | không |
| Rollback | `helm rollback` | nhờ Git, Argo CD |
| Cài phần mềm ngoài | chuẩn (cert-manager, Prometheus) | ít dùng |
| Dễ đọc | rối khi nhiều `if` | YAML thật |

**3 ý phải nói:**

1. Helm đóng gói, Kustomize vá.
2. Phần mềm bên ngoài cài bằng Helm.
3. Có thể kết hợp cả hai.

## 1. Overlay production chỉ ghi hai chỗ khác

Chạy `kubectl apply -k k8s/overlays/prod` với file dưới đây, Kustomize đọc toàn bộ YAML trong `base`, đổi tag của image `shop-api`, sửa số replica thành 4 rồi gửi kết quả lên cluster.

```yaml
# k8s/overlays/prod/kustomization.yaml
resources: [../../base]
images:
  - name: shop-api
    newTag: "3f9c2a1"
patches:
  - target: { kind: Deployment, name: shop-api }
    patch: |-
      - op: replace
        path: /spec/replicas
        value: 4
```

Thư mục `base` vẫn là YAML bình thường, mở ra đọc được ngay. Làm việc này bằng Helm thì Deployment phải viết lại thành template, chỗ nào có thể đổi thì thay bằng `{{ .Values... }}`.

## 2. App của mình dùng Kustomize, đồ của người khác dùng Helm

Hai service nội bộ, staging và production chỉ khác replica với tag, thì chọn Kustomize. Chưa có gì cần đóng gói, người mới khỏi học cú pháp template.

Chọn Helm khi chart được người khác cài: họ cần version rõ ràng, nhiều tuỳ chọn và lệnh rollback. Vì thế cert-manager hay Prometheus thường được cài bằng chart. Argo CD đọc được cả hai nên dùng song song vẫn ổn.

Chart ngoài thiếu tuỳ chọn bạn cần thì render bằng Helm rồi vá tiếp bằng Kustomize, qua mục `helmCharts` và cờ `--enable-helm`.

## Câu hỏi nối tiếp

- **Helm chia values theo môi trường thế nào?** Xem [Helm chart và values theo môi trường](https://steelreed.com/interview/devops/helm-charts-values-per-env/).
- **Xem YAML cuối trước khi apply?** `helm template` hoặc `kubectl kustomize k8s/overlays/prod`.
- **Bẫy:** Dựng chart riêng cho 2 service chỉ vì Helm có nhiều tính năng hơn. Vài tháng sau template đầy `{{ if }}` và không ai dám sửa.
