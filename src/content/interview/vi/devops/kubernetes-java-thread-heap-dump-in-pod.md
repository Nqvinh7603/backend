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

Có JDK thì `kubectl exec ... jcmd 1`; image distroless thì gắn **ephemeral container** có JDK. Heap dump ghi vào **volume**, và **rút pod khỏi traffic** trước.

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

1. Dump heap dừng JVM: rút pod khỏi Service trước.
2. Image thiếu tool: `kubectl debug --target`.
3. Bật sẵn dump khi OOM, ghi vào volume.

## 1. Lấy thread dump

Giống chụp ảnh cả văn phòng lúc mọi người đứng im: chụp 3 lần cách nhau vài giây để biết ai kẹt thật.

```bash
kubectl exec order-7f9c -- jcmd 1 Thread.print > t1.txt     # lặp 3 lần, cách 5 giây
kubectl debug -it order-7f9c --image=eclipse-temurin:25-jdk --target=app -- jcmd 1 Thread.print
```

Ephemeral container phải chạy **cùng UID** với app, không thì `jcmd` không attach được.

## 2. Lấy heap dump

- Rút pod khỏi traffic: `kubectl label pod order-7f9c app-`; ReplicaSet tạo pod thay, pod cũ ở lại để soi.
- `jcmd 1 GC.heap_dump /dumps/heap.hprof`, với `/dumps` là volume `emptyDir`.
- File gần bằng heap đang dùng: tính vào `ephemeral-storage`, có thể bị evict.

## 3. Chuẩn bị trước sự cố

- `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps`: `emptyDir` còn qua lần container restart.
- `-XX:+ExitOnOutOfMemoryError`: dump xong thì thoát để pod khởi động lại sạch.

## Câu hỏi nối tiếp

- **Không có `jcmd`, cũng không được dùng `kubectl debug`?** Có shell thì `kill -3 1`: JVM in thread dump ra stdout, đọc bằng `kubectl logs`.
- **OOMKilled (137) mà không có heap dump?** Kernel giết process, JVM không kịp dump; xem [pod Java bị OOMKilled](https://steelreed.com/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Bẫy:** "Cứ dump heap ngay trên pod đang nhận traffic." Dump dừng JVM nhiều giây: request timeout, liveness có thể giết pod giữa chừng.
