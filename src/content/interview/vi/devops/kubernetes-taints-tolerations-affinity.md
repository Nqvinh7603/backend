---
title: "Taint, toleration, nodeSelector và affinity khác nhau thế nào? Dùng khi nào?"
level: mid
access: pro
order: 620
subtopic: k8s-ops
tags: [kubernetes, scheduling, high-availability]
posts: [kubernetes-cho-backend-dev-phan-2]
related: [kubernetes-pod-pending-crashloop-imagepull-debug, kubernetes-pdb-node-drain, kubernetes-requests-limits-jvm-hpa]
quiz:
  question: "Cluster có 2 node GPU đắt tiền. Muốn chỉ job ML chạy trên đó, pod thường không được chen vào. Cách đúng?"
  options:
    - "Chỉ thêm nodeSelector `gpu=true` cho job ML"
    - "Đặt requests thật lớn cho pod thường"
    - "Taint node GPU; job ML có toleration và nodeSelector tới node GPU"
    - "Dùng pod anti-affinity cho pod thường"
  answer: 2
  why: "Taint đẩy mọi pod không có toleration ra khỏi node. Toleration chỉ cho phép, không kéo pod tới; cần thêm nodeSelector hoặc affinity để job ML chắc chắn vào node GPU."
  wrong:
    - "nodeSelector chỉ kéo job ML tới node GPU, không ngăn pod thường được xếp vào đó."
    - "Requests lớn làm pod thường khó xếp ở mọi node và giữ chỗ oan; scheduler vẫn có thể đặt chúng lên node GPU."
    - "Pod anti-affinity tách pod khỏi pod khác theo label, không tách pod khỏi một loại node."
---

## Trả lời ngắn

**nodeSelector, node affinity**: pod **chọn** node. **Taint**: node **từ chối** pod; **toleration** là vé cho pod được vào. **Pod anti-affinity, topology spread**: rải các bản sao ra nhiều node, nhiều zone.

| Cơ chế | Hướng | Dùng cho |
|---|---|---|
| nodeSelector | pod kéo về node có nhãn | `disktype=ssd` |
| node affinity | như trên, có bắt buộc hoặc ưu tiên | chọn zone, loại máy |
| taint + toleration | node đẩy pod không có vé | node GPU, node riêng |
| pod anti-affinity | pod tránh pod khác | replica không chung node |
| topology spread | rải đều theo zone | chịu được mất một zone |

**3 ý phải nói:**

1. Affinity kéo, taint đẩy.
2. Toleration không kéo pod tới.
3. Rải replica để mất một node không mất hết.

## 1. Node GPU riêng

Taint như phòng VIP có bảo vệ: không vé thì không vào; có vé chưa chắc bạn sẽ đi vào phòng đó.

```bash
kubectl label nodes gpu-1 dedicated=gpu
kubectl taint nodes gpu-1 dedicated=gpu:NoSchedule
```

```yaml
tolerations:
  - { key: dedicated, operator: Equal, value: gpu, effect: NoSchedule }
nodeSelector:
  dedicated: gpu
```

## 2. Rải replica theo zone

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: ScheduleAnyway
    labelSelector: { matchLabels: { app: api } }
```

3 replica nằm ở 3 zone: mất một zone vẫn còn 2.

## Câu hỏi nối tiếp

- **`NoSchedule` khác `NoExecute`?** `NoExecute` đuổi luôn pod đang chạy không có toleration.
- **Pod Pending vì affinity?** Luật bắt buộc quá chặt, không node nào khớp; đổi sang ưu tiên.
- **Bẫy:** "Có toleration là pod chạy trên node GPU." Không có nodeSelector thì scheduler vẫn có thể đặt nó ở node thường.
