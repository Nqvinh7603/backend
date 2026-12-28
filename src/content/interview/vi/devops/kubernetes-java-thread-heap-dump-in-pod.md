---
title: "App Java trong pod Kubernetes bị treo hoặc ngốn RAM. Lấy thread dump và heap dump thế nào, kể cả khi image không có shell?"
level: senior
access: max
order: 670
subtopic: k8s-ops
tags: [kubernetes, jvm, thread-dump, heap-dump, debugging]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [jvm-container-crashloop-oomkilled-debug, thread-dump-heap-dump-basics, heap-dump-mat-retained-heap-dominator-tree, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "Pod Java restart, `lastState` ghi `OOMKilled`, exit 137. Đã bật `-XX:+HeapDumpOnOutOfMemoryError` mà không thấy file dump. Vì sao?"
  options:
    - "`HeapDumpPath` phải trỏ vào `/tmp` thì JVM mới ghi được file"
    - "Heap dump tự động chỉ chạy khi image có sẵn công cụ `jcmd`"
    - "Kernel giết process vì vượt memory limit, JVM không có OutOfMemoryError để dump"
    - "Kubernetes xoá mọi file trong container ngay khi container bị restart"
  answer: 2
  why: "OOMKilled là cgroup của kernel giết process khi RSS vượt limit; JVM không ném OutOfMemoryError nên cờ dump không chạy. Heap dump tự động chỉ có khi heap Java hết trước."
  wrong:
    - "`HeapDumpPath` trỏ đâu cũng được miễn ghi được; không đặt thì JVM ghi vào thư mục làm việc."
    - "Với cờ này JVM tự dump khi có `OutOfMemoryError`, không cần `jcmd` hay công cụ JDK nào."
    - "Layer ghi của container đúng là mất khi restart, nhưng ở đây JVM còn chưa kịp tạo file dump nào."
---

## Trả lời ngắn

Image có JDK thì `kubectl exec` chạy `jcmd 1`. Image distroless thì `kubectl debug` gắn thêm container có JDK. Heap dump ghi vào volume, sau khi đã rút pod khỏi traffic.

```mermaid
flowchart TD
  A["Pod treo / RAM cao"] --> B{"Image có jcmd?"}
  B -->|"có"| C["kubectl exec: jcmd 1"]
  B -->|"không"| D["kubectl debug --target=app<br/>image JDK"]
  C --> E["Dump vào volume /dumps"]
  D --> E
  E --> F["kubectl cp về máy, mở MAT"]
```

**3 ý phải nói:**

1. Dump heap dừng JVM: rút pod trước.
2. Image thiếu tool: `kubectl debug --target`.
3. Bật sẵn dump khi OOM, ghi vào volume.

## 1. Lấy ba thread dump khi request treo

Request treo mà CPU thấp thường là thread đang chờ lock hoặc chờ DB. Một bản dump chưa kết luận được. Lấy ba bản cách nhau 5 giây, thread xử lý request nào đứng nguyên một dòng code ở cả ba là thread kẹt.

```bash
kubectl exec order-7f9c -- jcmd 1 Thread.print > t1.txt     # lặp 3 lần, cách 5 giây
kubectl debug -it order-7f9c --image=eclipse-temurin:25-jdk --target=app -- jcmd 1 Thread.print
```

Lệnh thứ hai dành cho image không có shell. Container gắn thêm phải chạy cùng UID với app, không thì `jcmd` không attach được.

## 2. Rút pod khỏi Service trước khi dump heap

`kubectl label pod order-7f9c app-` làm Service thôi gửi request vào pod. ReplicaSet tạo pod thay, pod cũ ở lại để soi. Lúc đó mới chạy `jcmd 1 GC.heap_dump /dumps/heap.hprof`, với `/dumps` là volume `emptyDir`.

File gần bằng heap đang dùng và tính vào `ephemeral-storage`, vượt limit là pod bị evict, mất luôn file. `kubectl cp` cần `tar` trong container; image distroless không có thì copy từ container debug, qua `/proc/1/root/dumps`.

## 3. Cờ JVM tự dump heap khi `OutOfMemoryError`

- `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps` tự dump khi heap hết. `emptyDir` còn nguyên qua lần container restart.
- `-XX:+ExitOnOutOfMemoryError` cho JVM thoát sau khi dump, để container khởi động lại sạch.

## Câu hỏi nối tiếp

- **Không có `jcmd`, cũng không được dùng `kubectl debug`?** Có shell thì `kill -3 1`: JVM in thread dump ra stdout, đọc bằng `kubectl logs`.
- **OOMKilled (137) mà không có heap dump?** Kernel giết process, JVM không kịp dump; xem [pod Java bị OOMKilled](https://steelreed.com/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Bẫy:** Dump heap trên pod đang nhận traffic làm JVM dừng nhiều giây. Request timeout hàng loạt, liveness có thể giết pod khi file mới ghi được một nửa.
