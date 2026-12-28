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
    - "Requests lớn làm pod thường khó xếp ở mọi node và giữ tài nguyên không dùng tới; scheduler vẫn có thể đặt chúng lên node GPU."
    - "Pod anti-affinity tách pod khỏi pod khác theo label, không tách pod khỏi một loại node."
---

## Trả lời ngắn

nodeSelector và affinity là pod chọn node. Taint là node từ chối pod, trừ pod có toleration. Anti-affinity và topology spread rải các replica ra.

| Cơ chế | Hướng | Dùng cho |
|---|---|---|
| nodeSelector | pod kéo về node có nhãn | `disktype=ssd` |
| node affinity | như trên, có bắt buộc hoặc ưu tiên | chọn zone, loại máy |
| taint + toleration | node đẩy pod không có toleration | node GPU, node riêng |
| pod anti-affinity | pod tránh pod khác | replica không chung node |
| topology spread | rải đều theo zone | chịu được mất một zone |

**3 ý phải nói:**

1. Affinity kéo, taint đẩy.
2. Toleration không kéo pod tới.
3. Rải replica để mất một node không mất hết.

## 1. Dành node GPU cho job ML bằng taint

Hai việc phải làm riêng: chặn pod thường, và đưa job ML tới đúng node.

```bash
kubectl label nodes gpu-1 dedicated=gpu
kubectl taint nodes gpu-1 dedicated=gpu:NoSchedule
```

Lệnh `taint` lo việc thứ nhất: pod không có toleration sẽ không được xếp lên `gpu-1`. Lệnh `label` chuẩn bị cho việc thứ hai, khai trong pod của job ML:

```yaml
tolerations:
  - { key: dedicated, operator: Equal, value: gpu, effect: NoSchedule }
nodeSelector:
  dedicated: gpu
```

`tolerations` cho phép job vào node, `nodeSelector` buộc nó phải vào. Bỏ `nodeSelector` thì job có thể rơi xuống một node không có GPU. Bỏ taint thì pod web chiếm máy đắt tiền.

## 2. Rải replica theo zone bằng `topologySpreadConstraints`

Scheduler vốn có rải pod, nhưng app quan trọng nên khai rõ:

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: ScheduleAnyway
    labelSelector: { matchLabels: { app: api } }
```

`maxSkew: 1` nghĩa là số pod giữa hai zone lệch nhau nhiều nhất 1, nên 3 replica vào 3 zone mỗi nơi một pod, mất một zone còn 2. `ScheduleAnyway` chỉ là ưu tiên: zone hết chỗ thì pod vẫn chạy ở zone khác. `DoNotSchedule` là bắt buộc, pod có thể kẹt `Pending`.

## Câu hỏi nối tiếp

- **`NoSchedule` khác `NoExecute` chỗ nào?** `NoSchedule` chỉ chặn pod mới. `NoExecute` đuổi cả pod đang chạy mà không có toleration.
- **Pod Pending vì affinity thì sửa sao?** Luật bắt buộc quá chặt, không node nào khớp. Đổi sang ưu tiên.
- **Bẫy:** Thêm mỗi toleration rồi chờ job lên node GPU. Nó vẫn có thể chạy ở node thường và báo không thấy GPU.
