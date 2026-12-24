---
status: hidden
title: "Rolling update trong Kubernetes chạy thế nào? maxSurge, maxUnavailable là gì, rollback bằng `kubectl rollout undo` ra sao?"
level: mid
access: pro
order: 560
subtopic: kubernetes
tags: [kubernetes, deployment, rolling-update, rollback]
posts: [kubernetes-cho-backend-dev-phan-2, chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes, blue-green-vs-canary-deployment]
quiz:
  question: "Deployment 4 pod, `maxSurge: 1`, `maxUnavailable: 0`. Image mới lỗi, pod mới không bao giờ ready. Chuyện gì xảy ra?"
  options:
    - "Cả 4 pod cũ bị thay hết, service sập hoàn toàn"
    - "Rollout dừng: 4 pod cũ vẫn phục vụ, 1 pod mới kẹt chưa ready"
    - "Kubernetes tự rollback về bản trước sau 10 phút"
    - "Pod mới vẫn nhận traffic vì đã ở trạng thái Running"
  answer: 1
  why: "Với `maxUnavailable: 0`, pod cũ chỉ bị xoá khi pod mới ready, nên rollout đứng yên. Kubernetes không tự rollback; quá `progressDeadlineSeconds` nó chỉ báo lỗi, người hoặc pipeline phải chạy `rollout undo`."
  wrong:
    - "`maxUnavailable: 0` không cho bớt pod cũ nào khi pod mới chưa ready, nên cả 4 vẫn chạy."
    - "Hết `progressDeadlineSeconds` (mặc định 10 phút) Deployment chỉ báo rollout lỗi, không tự rollback."
    - "Service chỉ gửi traffic tới pod Ready; pod Running mà chưa qua readiness thì không nằm trong endpoint."
---

## Trả lời ngắn

Deployment thay pod **từng đợt**: tạo pod mới, chờ **ready**, rồi xoá pod cũ. **maxSurge** là số pod được dư, **maxUnavailable** là số pod được thiếu. Hỏng thì `kubectl rollout undo` về **ReplicaSet** cũ.

```mermaid
flowchart TD
  A["Đổi image"] --> B["ReplicaSet mới +1 pod"]
  B --> C{"Pod mới ready?"}
  C -->|"có"| D["Xoá 1 pod cũ, lặp lại"]
  C -->|"không"| E["Rollout đứng<br/>pod cũ vẫn chạy"]
  E --> F["rollout undo"]
```

**3 ý phải nói:**

1. Readiness quyết định rollout đi tiếp.
2. `maxUnavailable: 0` giữ đủ pod.
3. Kubernetes không tự rollback.

## 1. Đặt maxSurge, maxUnavailable thế nào?

Giống thay ca bảo vệ: người mới tới và nhận ca xong thì người cũ mới về. Mặc định cả hai là **25%**.

| Cấu hình | Ý nghĩa | Hợp với |
| --- | --- | --- |
| `maxSurge: 1, maxUnavailable: 0` | luôn đủ pod, chậm hơn | API cần đủ công suất |
| `25%` / `25%` (mặc định) | nhanh, có lúc thiếu pod | nhiều pod |
| `maxSurge: 0, maxUnavailable: 1` | không tốn thêm tài nguyên | cluster hết chỗ |

## 2. Rollback thế nào?

Mỗi lần đổi pod template là một **revision**; ReplicaSet cũ được giữ lại (mặc định 10 bản).

```bash
kubectl rollout status deploy/order --timeout=5m   # pipeline chờ ở đây
kubectl rollout history deploy/order
kubectl rollout undo deploy/order                  # về revision trước
kubectl rollout undo deploy/order --to-revision=3
```

## 3. Rollback có đủ không?

Chỉ lùi **image và cấu hình pod**. Migration database đã chạy thì không lùi, nên schema phải hợp cả bản cũ lẫn mới. Dùng GitOps thì sửa Git, vì `undo` bằng tay sẽ bị đồng bộ đè lại.

## Câu hỏi nối tiếp

- **Bao lâu thì báo rollout hỏng?** `progressDeadlineSeconds`, mặc định 600 giây.
- **Cần thay hết pod cùng lúc?** `strategy: Recreate`, chấp nhận downtime.
- **Bẫy:** "Pod `Running` là rollout ổn." Running chưa phải ready; readiness kiểm sai thì rollout vẫn đi tiếp với pod lỗi.
