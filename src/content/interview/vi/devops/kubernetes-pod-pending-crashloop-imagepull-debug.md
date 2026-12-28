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

Trạng thái cho biết pod hỏng ở bước nào: chưa có node, chưa kéo được image, hay chạy rồi chết. Bắt đầu bằng `kubectl describe pod`, đọc phần Events.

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

## 1. Bốn lệnh kubectl để tìm nguyên nhân pod lỗi

Cột STATUS của lệnh đầu cho biết pod kẹt ở đâu và nên đọc gì tiếp.

```bash
kubectl get pod -n shop
kubectl describe pod api-7d9f -n shop      # Events ở cuối
kubectl logs api-7d9f -n shop --previous   # log trước lần restart
kubectl get events -n shop --sort-by=.lastTimestamp
```

Pod chưa chạy lần nào (`Pending`, `ImagePullBackOff`) thì không có log, phải đọc Events. Pod chạy rồi chết thì cần `--previous`, vì container hiện tại vừa khởi động lại, log gần như trống.

## 2. Cách sửa `Pending` và `ImagePullBackOff`

`Pending` kèm `FailedScheduling` nghĩa là chưa node nào nhận pod. Dòng event ghi luôn lý do: thiếu CPU hay memory thì giảm `requests` hoặc thêm node, còn lại thì kiểm tra PVC và taint.

`ImagePullBackOff` thì xem tag đó có trên registry không. Tag đúng mà registry là private thì pod đang thiếu `imagePullSecrets`.

## 3. Nguyên nhân thường gặp của `CrashLoopBackOff`

Ở `CrashLoopBackOff`, Kubernetes đang chờ để khởi động lại, mỗi lần chết chờ lâu hơn, tối đa 5 phút. Lỗi nằm ở app hoặc cấu hình. Với Spring Boot, hay gặp:

- Thiếu biến môi trường.
- Không nối được database.
- Liveness probe giết app khi nó chưa khởi động xong.

## Câu hỏi nối tiếp

- **Exit code 137, 1, 143 là gì?** 137 là bị kill, thường do OOM; 1 là app tự thoát vì lỗi; 143 là nhận SIGTERM.
- **Pod Java bị OOMKilled thì sao?** Xem [Pod Java bị OOMKilled](https://steelreed.com/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Bẫy:** Xoá pod cho nó chạy lại thì Deployment dựng một pod y hệt, lỗi y hệt, mà log của lần chết trước thì mất.
