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

**Drain** đuổi mọi pod khỏi node. **PDB** đặt giới hạn: còn ít nhất N pod (`minAvailable`) hoặc vắng tối đa N pod (`maxUnavailable`). Drain gặp PDB thì **chờ**.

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

## 1. Khai báo

Như lịch trực quầy: lúc nào cũng phải còn ít nhất một người, ai muốn nghỉ thì chờ người khác vào thay.

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: api }
spec:
  maxUnavailable: 1
  selector:
    matchLabels: { app: api }
```

## 2. Lỗi hay gặp

- 1 replica với `minAvailable: 1`: drain không bao giờ xong, nâng cấp node kẹt.
- Có PDB nhưng 2 replica cùng node: node chết là mất cả hai; thêm topology spread.
- Thiếu readiness probe: pod được tính "sẵn sàng" khi app chưa nhận request.
- App đang thiếu pod khoẻ thì cả pod CrashLoop cũng không bị đuổi được, drain kẹt: đặt `unhealthyPodEvictionPolicy: AlwaysAllow`.

## Câu hỏi nối tiếp

- **`minAvailable` hay `maxUnavailable`?** `maxUnavailable` vẫn đúng khi HPA đổi số replica.
- **Rolling update không downtime?** Xem [Deploy không downtime](https://steelreed.com/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
- **Bẫy:** "Có PDB thì node chết cũng không sao." PDB không chống được sự cố; chỉ nhiều replica trên nhiều node mới chống được.
