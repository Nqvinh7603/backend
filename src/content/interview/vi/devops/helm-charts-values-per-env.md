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

Helm là trình quản lý gói cho Kubernetes. Chart chứa template YAML, values điền vào chỗ trống, mỗi lần cài thành một release rollback được. Vài service đơn giản thì Kustomize đủ.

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

## 1. Tách file values cho staging và production

Hai môi trường dùng chung Deployment, Service, Ingress; chỉ khác số replica, domain và request CPU. Phần chung nằm trong template, giá trị mặc định nằm trong `values.yaml`, còn `values-prod.yaml` chỉ ghi vài dòng khác đi. File đứng sau ghi đè file đứng trước:

```bash
helm upgrade --install order ./chart \
  -f values.yaml -f values-prod.yaml \
  --set image.tag=3f9c2ab                 # tag theo git SHA
helm rollback order 6                     # về revision 6
```

Copy chart thành hai thư mục thì sớm muộn có người sửa một bên mà quên bên kia. Viết `if env == prod` trong template thì thêm môi trường nào cũng phải sửa template.

## 2. Khi nào dùng Kustomize thay cho Helm

Kustomize giữ YAML gốc nguyên vẹn rồi vá thêm theo môi trường, có sẵn trong `kubectl apply -k`. Service của team mình, khác nhau vài con số, thì nên bắt đầu ở đây vì đọc file nào cũng ra YAML thật. Khi chart phải đưa cho team khác cài với nhiều tuỳ chọn, Helm mới đáng cái giá là template khó đọc hơn.

## 3. Khi nào chưa cần viết Helm chart

Một môi trường, hai ba manifest thì `kubectl apply -f` là xong. Thêm Helm lúc này là thêm một lớp phải debug. Riêng phần mềm của người khác như cert-manager hay Prometheus thì vẫn nên cài bằng Helm, vì đã có người làm và bảo trì chart sẵn.

## Câu hỏi nối tiếp

- **Xem trước YAML Helm sẽ gửi thế nào?** `helm template`, hoặc plugin `helm diff` để so với bản đang chạy.
- **Secret để trong values được không?** Đừng commit dạng thô; dùng External Secrets, hoặc mã hoá bằng SOPS.
- **Bẫy:** Tưởng `helm rollback` kéo cả database về. Nó chỉ lùi object Kubernetes, nên code cũ sẽ chạy trên schema mới.
