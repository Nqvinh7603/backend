---
status: hidden
title: "ConfigMap và Secret khác nhau thế nào? Nạp qua env hay volume, đổi config thì pod có tự cập nhật không?"
level: mid
access: pro
order: 520
subtopic: kubernetes
tags: [kubernetes, configmap, secret, configuration]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, secrets-management-ci-kubernetes, twelve-factor-app-spring-boot]
quiz:
  question: "App đọc `DB_POOL_SIZE` từ ConfigMap qua `env`. Sửa ConfigMap từ 10 thành 20 bằng `kubectl apply`. Pod đang chạy thấy gì?"
  options:
    - "Thấy 20 sau khoảng một phút, kubelet tự đồng bộ"
    - "Vẫn thấy 10 cho tới khi pod được tạo lại"
    - "Pod tự restart ngay vì ConfigMap đã đổi"
    - "Thấy 20 ngay nhưng chỉ ở pod mới khởi động sau đó"
  answer: 1
  why: "Biến môi trường chỉ được đọc lúc container start. Volume mới tự cập nhật (trễ khoảng một phút); muốn pod nhận env mới thì phải rollout lại."
  wrong:
    - "Kubelet chỉ tự đồng bộ ConfigMap mount qua volume; env được nạp một lần lúc container khởi động."
    - "Kubernetes không restart pod khi ConfigMap đổi; phải tự chạy `kubectl rollout restart`."
    - "Đúng với pod tạo sau, nhưng câu hỏi là về pod đang chạy, và chúng vẫn giữ 10."
---

## Trả lời ngắn

ConfigMap chứa cấu hình. Secret chứa mật khẩu, nhưng chỉ base64 chứ không mã hoá. Nạp qua env thì phải tạo lại pod mới thấy giá trị mới, qua volume thì file tự đổi.

| Cách nạp | Đổi config thì | Hợp với |
| --- | --- | --- |
| `env` / `envFrom` | phải rollout lại pod | giá trị ít đổi |
| volume (file) | file đổi sau ~1 phút | cert, file cấu hình |
| volume có `subPath` | không bao giờ đổi | tránh dùng |

**3 ý phải nói:**

1. Secret cần RBAC, mã hoá etcd.
2. Env đọc một lần lúc start.
3. Đổi config thì chủ động rollout.

## 1. Env không cập nhật khi sửa ConfigMap

`DB_POOL_SIZE` là 10, nằm trong ConfigMap `order-config`, container nạp thành biến môi trường:

```yaml
envFrom:
  - configMapRef: { name: order-config }   # SPRING_PROFILES_ACTIVE, ...
  - secretRef:    { name: order-db }       # DB_PASSWORD
```

Bạn `kubectl apply` giá trị 20. Biến môi trường chỉ được đọc lúc container khởi động, nên pod đang chạy vẫn giữ 10. Kubernetes không tự restart pod.

Mount qua volume thì kubelet đổi file sau khoảng một phút. Đọc lại file đó là việc của app.

## 2. Tự động rollout khi ConfigMap thay đổi

Chạy `kubectl rollout restart deployment/order` sau khi sửa là đủ, nhưng dễ quên. Nên để công cụ lo: chart Helm ghi hash của config vào annotation của pod, Kustomize gắn hash vào tên ConfigMap. Hash đổi thì pod được tạo lại.

Muốn rollback dễ thì đặt tên theo phiên bản như `order-config-v7`, kèm `immutable: true` để không ai sửa nhầm.

## 3. Bảo vệ Secret bằng RBAC và mã hoá etcd

`kubectl get secret order-db -o yaml` rồi giải base64 là ra `DB_PASSWORD`. Vì vậy phải siết RBAC, và mã hoá etcd để người lấy được bản backup không đọc nổi. Tốt hơn nữa: giữ mật khẩu ở Vault hay AWS Secrets Manager, đồng bộ bằng External Secrets.

## Câu hỏi nối tiếp

- **Giới hạn kích thước?** Mỗi ConfigMap hay Secret tối đa 1 MiB.
- **Spring Boot đọc Secret dạng file?** `spring.config.import=configtree:/etc/secrets/`.
- **Bẫy:** Commit Secret YAML lên Git là lộ mật khẩu. Base64 giải trong một giây, và xoá file đi thì lịch sử Git vẫn còn.
