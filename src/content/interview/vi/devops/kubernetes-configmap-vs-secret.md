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

**ConfigMap** chứa cấu hình; **Secret** chứa mật khẩu, chỉ **base64**, không mã hoá. Nạp qua **env** thì đổi config phải **tạo lại pod**; qua **volume** thì file tự đổi sau ~1 phút.

| Cách nạp | Đổi config thì | Hợp với |
| --- | --- | --- |
| `env` / `envFrom` | phải rollout lại pod | giá trị ít đổi |
| volume (file) | file đổi sau ~1 phút | cert, file cấu hình |
| volume có `subPath` | không bao giờ đổi | tránh dùng |

**3 ý phải nói:**

1. Secret cần RBAC, mã hoá etcd.
2. Env đọc một lần lúc start.
3. Đổi config thì chủ động rollout.

## 1. Tạo và dùng thế nào?

Giống bảng thông báo (ConfigMap) và két nhỏ (Secret) trong văn phòng: ai cũng đọc được bảng, két chỉ người có quyền mở.

```yaml
envFrom:
  - configMapRef: { name: order-config }   # SPRING_PROFILES_ACTIVE, ...
  - secretRef:    { name: order-db }       # DB_PASSWORD
```

## 2. Đổi config thì pod có restart không?

Không. Kubernetes không restart pod khi ConfigMap đổi. Cách hay dùng:

- `kubectl rollout restart deployment/order` sau khi sửa.
- Helm ghi **hash của config** vào annotation của pod, Kustomize gắn hash vào tên ConfigMap: config đổi là rollout.
- ConfigMap `immutable: true` kèm tên theo phiên bản (`order-config-v7`): rollback dễ, không sửa nhầm.

## 3. Secret an toàn tới đâu?

Ai đọc được Secret qua API là có mật khẩu. Cần **RBAC** chặt, **mã hoá etcd**, và tốt hơn là đồng bộ từ kho ngoài (Vault, AWS Secrets Manager) bằng External Secrets.

## Câu hỏi nối tiếp

- **Giới hạn kích thước?** Mỗi ConfigMap hay Secret tối đa 1 MiB.
- **Spring Boot đọc Secret dạng file?** `spring.config.import=configtree:/etc/secrets/`.
- **Bẫy:** "Commit Secret YAML lên Git cũng được vì đã base64." Ai cũng giải được base64 trong một giây.
