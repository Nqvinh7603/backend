---
status: hidden
title: "Helm là gì? Chart, values cho từng môi trường dùng thế nào, khi nào không đáng dùng Helm?"
level: mid
access: pro
order: 1110
subtopic: gitops-helm
tags: [kubernetes, helm, kustomize, deployment]
posts: [kubernetes-cho-backend-dev-phan-2, gitops-va-argo-cd]
related: [kubernetes-configmap-vs-secret, kubernetes-rolling-update-rollback, gitops-argocd-vs-push-deploy]
quiz:
  question: "Staging và production chỉ khác số replica, domain và request CPU. Cách nào gọn nhất với Helm?"
  options:
    - "Copy chart thành hai thư mục, mỗi môi trường sửa riêng"
    - "Viết `if env == prod` khắp nơi trong template"
    - "Một chart; `values-staging.yaml`, `values-prod.yaml` chỉ ghi phần khác"
    - "Bỏ values, sửa YAML trên cluster bằng `kubectl edit` sau khi cài"
  answer: 2
  why: "Chart giữ phần chung, file values theo môi trường chỉ ghi phần khác. Copy chart làm hai bản lệch dần; `kubectl edit` bị lần deploy sau ghi đè."
  wrong:
    - "Hai bản copy sẽ lệch dần: sửa một chỗ là phải nhớ sửa cả bên kia."
    - "Template đầy `if` rất khó đọc, và thêm môi trường mới lại phải sửa template. Phần khác nhau nên nằm trong values."
    - "Sửa tay trên cluster không nằm trong Git và bị lần `helm upgrade` sau ghi đè."
---

## Trả lời ngắn

**Helm** là trình quản lý gói cho Kubernetes: **chart** là template YAML, **values** điền chỗ trống, mỗi lần cài là một **release** rollback được. Vài service đơn giản thì **Kustomize** đủ.

```mermaid
flowchart TD
  C["Chart: templates/"] --> R["helm upgrade --install"]
  V["values.yaml<br/>+ values-prod.yaml"] --> R
  R --> K["YAML gửi lên cluster"]
  K --> H["Release revision 7<br/>helm rollback được"]
```

**3 ý phải nói:**

1. Một chart, mỗi môi trường một file values.
2. Release có lịch sử, rollback được.
3. Template phức tạp thì khó đọc.

## 1. Dùng thế nào cho nhiều môi trường?

Giống mẫu hợp đồng có chỗ trống: một mẫu chung, mỗi khách điền tên và số tiền riêng.

```bash
helm upgrade --install order ./chart \
  -f values.yaml -f values-prod.yaml \
  --set image.tag=3f9c2ab                 # tag theo git SHA
helm rollback order 6                     # về revision 6
```

File sau ghi đè file trước, nên `values-prod.yaml` chỉ cần ghi phần khác.

## 2. Helm hay Kustomize?

| | Helm | Kustomize |
| --- | --- | --- |
| Cách làm | template + values | YAML gốc + overlay vá |
| Mạnh khi | phát hành chart cho người khác, cài phần mềm có sẵn | vài service nội bộ |
| Yếu khi | template nhiều `if`, khó đọc | logic phức tạp |

Kustomize có sẵn trong `kubectl apply -k`, không cần cài thêm.

## 3. Khi nào không đáng dùng?

Chỉ 2–3 manifest, một môi trường: thêm Helm là thêm một lớp phải học và debug. Vẫn nên dùng Helm để **cài phần mềm của người khác** (cert-manager, Prometheus) vì chart chính thức đã có sẵn.

## Câu hỏi nối tiếp

- **Xem YAML Helm sẽ gửi?** `helm template`, hoặc plugin `helm diff` để so với bản đang chạy.
- **Secret trong values?** Không commit; dùng External Secrets hoặc SOPS.
- **Bẫy:** "`helm rollback` lùi được cả database." Nó chỉ lùi object Kubernetes.
