---
title: "PodDisruptionBudget là gì? Vì sao drain node để nâng cấp mà service vẫn sập?"
level: mid
access: pro
order: 630
subtopic: k8s-ops
tags: [kubernetes, high-availability, maintenance]
posts: [kubernetes-cho-backend-dev-phan-2]
related: [kubernetes-taints-tolerations-affinity, zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes]
quiz:
  question: "Deployment 2 replica, cả 2 nằm cùng một node. Admin chạy `kubectl drain` node đó, không có PDB. Chuyện gì xảy ra?"
  options:
    - "Kubernetes đợi pod mới ready rồi mới đuổi pod cũ"
    - "Cả 2 pod bị đuổi cùng lúc, service không còn pod nào cho tới khi pod mới ready"
    - "Drain bị từ chối vì còn pod"
    - "Pod được chuyển nguyên trạng sang node khác"
  answer: 1
  why: "Drain đuổi mọi pod trên node; không có PDB thì không gì giới hạn số pod bị đuổi cùng lúc. PDB `maxUnavailable: 1` bắt drain chờ tới khi pod kia sẵn sàng ở node khác."
  wrong:
    - "Đó là cách rolling update của Deployment làm; drain chỉ đuổi pod và không chờ pod thay thế nếu không có PDB."
    - "Drain đuổi pod của Deployment bình thường; nó chỉ dừng chờ khi có PDB chặn."
    - "Kubernetes không dời pod: pod cũ bị xoá, ReplicaSet tạo pod mới ở node khác và khởi động lại từ đầu."
---

## Trả lời ngắn

Drain đuổi mọi pod khỏi node. PDB quy định phải còn ít nhất mấy pod (`minAvailable`) hoặc được vắng mấy pod (`maxUnavailable`), nên drain phải chờ.

| Gián đoạn | PDB có chặn? |
|---|---|
| `kubectl drain`, nâng cấp node pool | có |
| Cluster Autoscaler gỡ node | có |
| node chết, mất điện | không |
| `kubectl delete pod`, rolling update | không |

**3 ý phải nói:**

1. PDB chỉ chặn gián đoạn có chủ đích.
2. Cần từ 2 replica, rải trên nhiều node.
3. PDB quá chặt làm drain kẹt mãi.

## 1. Giới hạn số pod bị đuổi bằng `maxUnavailable`

Tới lịch nâng cấp, admin gõ `kubectl drain node-3`, mà hai replica của `api` đều nằm trên node đó. Không có PDB thì cả hai bị đuổi gần như cùng lúc, service trống cho tới khi pod mới ở node khác ready.

PDB này chỉ cho vắng một pod mỗi lúc:

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: api }
spec:
  maxUnavailable: 1
  selector:
    matchLabels: { app: api }
```

Drain đuổi pod thứ nhất, pod thứ hai bị từ chối. `kubectl drain` thử lại tới khi pod thay thế ready.

## 2. PDB quá chặt làm drain kẹt

Hay gặp nhất là app có 1 replica mà đặt `minAvailable: 1`. Đuổi pod đó thì còn 0, nên PDB không bao giờ cho. Tăng lên 2 replica là qua.

Khó thấy hơn là lúc app đang thiếu pod khoẻ: mặc định PDB chặn cả việc đuổi pod CrashLoop. Đặt `unhealthyPodEvictionPolicy: AlwaysAllow` để drain đi tiếp.

## 3. Có PDB mà service vẫn sập

Hai replica chung một node, node mất điện là mất cả hai. Thêm topology spread để chúng nằm ở hai node.

Thiếu readiness probe thì pod vừa chạy đã được tính là sẵn sàng, drain đuổi tiếp pod cũ khi app mới chưa nhận được request.

## Câu hỏi nối tiếp

- **`minAvailable` hay `maxUnavailable`?** Chọn `maxUnavailable`, vì nó vẫn đúng khi HPA đổi số replica.
- **Rolling update không downtime thì làm sao?** PDB không quản việc đó, xem [Deploy không downtime](https://steelreed.com/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
- **Bẫy:** Trông vào PDB để chịu được node chết thì vẫn sập như thường. Việc đó cần nhiều replica trên nhiều node.
