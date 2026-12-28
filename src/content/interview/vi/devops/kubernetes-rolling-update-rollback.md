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

Deployment tạo pod mới, chờ ready rồi mới bớt pod cũ. `maxSurge` là số pod được dư, `maxUnavailable` là số được thiếu. Hỏng thì `kubectl rollout undo`.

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

## 1. Rolling update với `maxSurge` và `maxUnavailable`

Có 4 pod v1, đặt `maxSurge: 1, maxUnavailable: 0`. Đổi image xong, ReplicaSet mới dựng pod v2 đầu tiên, lúc này có 5 pod. Pod đó ready thì một pod v1 bị xoá, rồi lặp lại tới hết. Lúc nào cũng đủ 4 pod phục vụ, hợp với API cần đủ công suất, dù chậm hơn.

Mặc định cả hai là 25%, tức 4 pod được dư 1 và thiếu 1: nhanh hơn, đổi lại có lúc chỉ còn 3. Cluster hết chỗ cho pod dư thì dùng `maxSurge: 0, maxUnavailable: 1`.

## 2. Rollback bằng `kubectl rollout undo`

Image v2 lỗi thì rollout đứng yên, 4 pod v1 vẫn phục vụ. Quá `progressDeadlineSeconds` (mặc định 600 giây) Deployment chỉ báo rollout hỏng, người hoặc pipeline phải tự rollback:

```bash
kubectl rollout status deploy/order --timeout=5m   # pipeline chờ ở đây
kubectl rollout history deploy/order
kubectl rollout undo deploy/order                  # về revision trước
kubectl rollout undo deploy/order --to-revision=3
```

Lùi được nhờ ReplicaSet cũ vẫn còn, mặc định 10 bản. Mỗi lần đổi pod template sinh ra một revision.

## 3. `rollout undo` không hoàn tác migration

`undo` chỉ trả lại pod template: image, biến môi trường, probe. Migration đã chạy thì vẫn nằm trong database, nên schema phải dùng được với cả bản cũ lẫn bản mới.

Dùng GitOps thì revert trong Git. Gõ `undo` bằng tay, lần đồng bộ sau đưa bản lỗi trở lại.

## Câu hỏi nối tiếp

- **Hai phiên bản không được chạy cùng lúc thì sao?** Dùng `strategy: Recreate`: tắt hết pod cũ rồi mới bật pod mới, chấp nhận downtime.
- **Trong lúc rollout, người dùng gặp bản nào?** Cả hai, nên API mới phải tương thích với client đang gọi bản cũ.
- **Bẫy:** Thấy pod `Running` mà yên tâm là vội. Readiness kiểm sai thì rollout vẫn đi tiếp và thay hết pod tốt bằng pod lỗi.
