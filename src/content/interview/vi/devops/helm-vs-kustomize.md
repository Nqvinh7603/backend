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

**Helm**: **template** + `values.yaml`, đóng gói thành chart có version, cài, nâng cấp, rollback như package. **Kustomize**: không template, **base** YAML thuần + **overlay** vá theo môi trường, có sẵn trong `kubectl apply -k`.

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

## 1. Kustomize trông thế nào?

Helm như mẫu đơn có chỗ trống để điền; Kustomize như bản gốc dán thêm vài tờ giấy note sửa dòng.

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

## 2. Chọn thế nào?

- Service nội bộ, ít khác biệt giữa môi trường: Kustomize.
- Chart cho team khác cài, nhiều tuỳ chọn: Helm.
- Argo CD đọc được cả hai; nhiều team dùng Helm cho phần mềm ngoài, Kustomize cho app của mình.

## Câu hỏi nối tiếp

- **Values theo môi trường trong Helm?** Xem [Helm chart và values theo môi trường](https://steelreed.com/interview/devops/helm-charts-values-per-env/).
- **Xem YAML cuối trước khi apply?** `helm template` hoặc `kubectl kustomize overlays/prod`.
- **Bẫy:** "Helm có template nên lúc nào cũng hơn." Chart cho 2 service mà đầy `{{ if }}` thì không ai dám sửa.
