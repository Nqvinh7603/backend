---
title: "Pod kẹt `Pending`, `ImagePullBackOff` hay `CrashLoopBackOff`: mỗi trạng thái nghĩa là gì, gỡ bằng lệnh nào?"
level: junior
access: pro
order: 610
subtopic: k8s-ops
tags: [kubernetes, kubectl, troubleshooting]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, jvm-container-crashloop-oomkilled-debug, kubernetes-readiness-liveness-probes]
quiz:
  question: "Pod báo `CrashLoopBackOff`. `kubectl logs` không thấy gì vì container vừa khởi động lại. Lệnh nào xem log của lần chết trước?"
  options:
    - "`kubectl logs <pod> --previous`"
    - "`kubectl get pod -o wide`"
    - "`kubectl delete pod` để tạo lại"
    - "`kubectl top pod`"
  answer: 0
  why: "`--previous` lấy log của container trước lần restart, nơi có stack trace. `kubectl describe` cho thêm exit code và lý do như OOMKilled."
  wrong:
    - "Lệnh này chỉ thêm IP và node của pod, không in log."
    - "Pod mới vẫn crash vì cùng lý do, còn log của lần chết trước thì mất theo pod cũ."
    - "Lệnh này chỉ hiện CPU và memory đang dùng, không cho biết vì sao container chết."
---

## Trả lời ngắn

Trạng thái cho biết hỏng ở **bước nào**: chưa xếp được chỗ (**Pending**), không kéo được image (**ImagePullBackOff**), chạy rồi chết liên tục (**CrashLoopBackOff**). Lệnh đầu tiên luôn là **`kubectl describe pod`**, đọc phần **Events**.

| Trạng thái | Hay do | Xem gì |
|---|---|---|
| Pending | thiếu CPU/RAM, PVC chưa sẵn, taint | Events: `FailedScheduling` |
| ImagePullBackOff | sai tên, tag; thiếu quyền registry | Events: `Failed to pull` |
| CrashLoopBackOff | app lỗi khi khởi động, thiếu config | `logs --previous`, exit code |
| OOMKilled | vượt memory limit | Last State, exit 137 |

**3 ý phải nói:**

1. `describe` và Events trước.
2. Crash thì xem log lần trước.
3. Đọc exit code.

## 1. Gỡ theo trình tự nào?

Như khám bệnh: hỏi triệu chứng (status), xem bệnh án (describe), rồi mới xét nghiệm (logs).

```bash
kubectl get pod -n shop
kubectl describe pod api-7d9f -n shop      # Events ở cuối
kubectl logs api-7d9f -n shop --previous   # log trước lần restart
kubectl get events -n shop --sort-by=.lastTimestamp
```

## 2. Sửa từng loại thế nào?

- **Pending**: giảm `requests`, thêm node, kiểm tra PVC và taint.
- **ImagePullBackOff**: kiểm tra tag có trên registry, thêm `imagePullSecrets` cho registry private.
- **CrashLoopBackOff**: thiếu biến môi trường, không nối được DB, hoặc liveness probe giết app trước khi khởi động xong.

## Câu hỏi nối tiếp

- **Exit code 137, 1, 143?** 137: bị kill (thường do OOM), 1: app tự thoát vì lỗi, 143: nhận SIGTERM.
- **Pod Java bị OOMKilled?** Xem [Pod Java bị OOMKilled](https://steelreed.com/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Bẫy:** xoá pod cho nó chạy lại: Deployment tạo pod y hệt, lỗi y hệt, và mất luôn log lần trước.
