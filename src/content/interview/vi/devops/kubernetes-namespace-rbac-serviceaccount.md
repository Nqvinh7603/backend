---
status: hidden
title: "Namespace, RBAC và ServiceAccount trong Kubernetes là gì? Cấp quyền cho pod và cho dev thế nào?"
level: mid
access: pro
order: 590
subtopic: kubernetes
tags: [kubernetes, rbac, namespace, security]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-configmap-vs-secret, secrets-management-ci-kubernetes, aws-iam-user-role-policy]
quiz:
  question: "Dev cần xem log pod trong namespace `shop` nhưng không được đọc Secret. Cấp quyền thế nào là đúng?"
  options:
    - "Role trong `shop` cho `pods`, `pods/log` với get, list; RoleBinding cho nhóm dev"
    - "ClusterRoleBinding với `cluster-admin`, rồi dặn dev đừng đọc Secret"
    - "Tạo namespace riêng cho dev vì namespace tự chặn đọc Secret"
    - "Dùng ServiceAccount `default` của namespace để dev đăng nhập"
  answer: 0
  why: "RBAC chỉ cho phép, không có luật cấm; không liệt kê `secrets` là không đọc được. Namespace chỉ chia nhóm tài nguyên, tự nó không chặn quyền."
  wrong:
    - "`cluster-admin` đọc được mọi Secret trên cả cluster; lời dặn không phải là kiểm soát quyền."
    - "Namespace chỉ chia nhóm tài nguyên, không chặn quyền; và log cần xem nằm ở `shop`, không ở namespace mới."
    - "ServiceAccount là danh tính cho pod, không cho người; dùng chung token thì không biết ai đã làm gì."
---

## Trả lời ngắn

Namespace chia cluster thành nhiều khu. Role liệt kê quyền, RoleBinding gán Role cho người hoặc cho ServiceAccount, tức danh tính của pod.

```mermaid
flowchart TD
  U["Nhóm dev"] --> RB["RoleBinding"]
  SA["ServiceAccount của pod"] --> RB
  RB --> R["Role: get, list pods"]
  R --> NS["Chỉ trong namespace shop"]
```

**3 ý phải nói:**

1. RBAC chỉ cho phép, không có luật cấm.
2. Role theo namespace, ClusterRole toàn cluster.
3. Pod không gọi API thì tắt token.

## 1. Cấp quyền đọc log nhưng không đọc được Secret

Tạo một Role trong namespace `shop` cho `pods` và `pods/log` với `get`, `list`, rồi một RoleBinding gán Role đó cho nhóm dev. Không cần dòng nào cấm Secret, vì RBAC chỉ có luật cho phép: không liệt kê `secrets` là không đọc được.

| Object | Phạm vi |
| --- | --- |
| Role | quyền trong một namespace |
| ClusterRole | quyền toàn cluster, hoặc dùng lại cho nhiều namespace |
| RoleBinding | gán quyền trong một namespace |
| ClusterRoleBinding | gán quyền cho cả cluster (cẩn thận) |

Nhiều namespace cần cùng một bộ quyền thì viết một ClusterRole, rồi tạo RoleBinding ở từng nơi. Quyền vẫn chỉ có hiệu lực trong namespace của RoleBinding.

## 2. Tắt token ServiceAccount khi không cần

Pod nào cũng chạy dưới một ServiceAccount, và Kubernetes mặc định mount token của nó vào container. Kẻ chiếm được pod cầm token đó gọi API Kubernetes. App Spring Boot hầu hết không gọi API này, nên tắt đi:

```yaml
spec:
  serviceAccountName: order-service
  automountServiceAccountToken: false
```

Trên EKS, ServiceAccount còn gắn được IAM role qua Pod Identity, app đọc S3 không cần access key.

## 3. Namespace không chặn mạng giữa các pod

Namespace chia tên, quota và phạm vi RBAC, còn mạng thì để mở. Muốn chặn pod gọi chéo phải thêm NetworkPolicy.

## Câu hỏi nối tiếp

- **Kiểm một người có quyền không?** `kubectl auth can-i get secrets -n shop --as alice`.
- **Giới hạn tài nguyên mỗi team?** `ResourceQuota` và `LimitRange` theo namespace.
- **Bẫy:** Cấp `list` trên `secrets` để dev xem mỗi cái tên là đã lộ mật khẩu, vì `list` trả về cả nội dung Secret.
