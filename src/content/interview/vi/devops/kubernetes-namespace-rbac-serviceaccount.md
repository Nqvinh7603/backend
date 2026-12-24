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

**Namespace** chia cluster thành nhiều khu. **RBAC**: **Role** liệt kê quyền, **RoleBinding** gán Role cho người hoặc **ServiceAccount** (danh tính của pod).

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

## 1. Bốn object RBAC khác nhau thế nào?

Giống thẻ ra vào toà nhà: Role là danh sách phòng được vào, Binding là in tên người lên thẻ.

| Object | Phạm vi |
| --- | --- |
| Role | quyền trong một namespace |
| ClusterRole | quyền toàn cluster, hoặc dùng lại cho nhiều namespace |
| RoleBinding | gán quyền trong một namespace |
| ClusterRoleBinding | gán quyền cho cả cluster (cẩn thận) |

## 2. Pod Spring Boot cần ServiceAccount không?

Hầu hết app không gọi API Kubernetes, nên tắt token: pod bị chiếm cũng không có gì để dùng. Trên EKS, ServiceAccount còn gắn được **IAM role** (Pod Identity) để đọc S3 không cần access key.

```yaml
spec:
  serviceAccountName: order-service
  automountServiceAccountToken: false
```

## 3. Namespace chặn được gì?

Namespace chỉ **chia nhóm**: tên, quota, RBAC theo khu. Mặc định pod namespace này vẫn gọi được pod namespace khác; muốn chặn mạng phải thêm **NetworkPolicy**.

## Câu hỏi nối tiếp

- **Kiểm một người có quyền không?** `kubectl auth can-i get secrets -n shop --as alice`.
- **Giới hạn tài nguyên mỗi team?** `ResourceQuota` và `LimitRange` theo namespace.
- **Bẫy:** "Cấp `list secrets` để dev chỉ xem tên." `list` trả về luôn nội dung Secret.
