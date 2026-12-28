---
title: "Thread dump và heap dump là gì? Lấy bằng lệnh nào?"
level: junior
access: pro
order: 320
subtopic: production-troubleshooting
tags: [thread-dump, heap-dump, jcmd]
related: [java-memory-leak-basics, java-high-cpu-hang-troubleshooting, java-outofmemoryerror-types-memory-leak]
quiz:
  question: "App Java không trả lời request nhưng CPU gần 0%. Muốn biết các thread đang kẹt ở đâu, lấy gì trước?"
  options:
    - "Thread dump (`jcmd <pid> Thread.print`), xem thread đang chờ ở dòng nào"
    - "Heap dump, vì nó nhẹ hơn và lấy nhanh hơn thread dump"
    - "Khởi động lại app rồi đọc log lúc khởi động"
    - "Tăng `-Xmx` rồi theo dõi thêm một ngày"
  answer: 0
  why: "Thread dump cho stack trace từng thread: thấy ngay thread chờ lock, chờ DB hay chờ mạng. Heap dump chụp object trong heap, dùng cho bài toán bộ nhớ, nặng và chậm hơn nhiều."
  wrong:
    - "Heap dump nặng và chậm hơn nhiều, và nó chụp object chứ không cho biết thread đang kẹt ở dòng nào."
    - "Restart xoá mất trạng thái đang kẹt, và log khởi động không nói gì về chỗ kẹt lúc trước."
    - "CPU gần 0% cho thấy thread đang chờ thứ gì đó, không phải thiếu heap; thêm bộ nhớ không gỡ được chỗ chờ."
---

## Trả lời ngắn

Thread dump cho biết từng thread đang ở dòng code nào, lấy khi app treo, chậm hoặc CPU cao. Heap dump ghi lại object trong heap, lấy khi đầy bộ nhớ. Cả hai dùng `jcmd`.

| | Thread dump | Heap dump |
|---|---|---|
| Chụp gì | stack trace từng thread | object trong heap |
| Khi nào | treo, chậm, CPU cao | OOM, nghi leak |
| Kích thước | vài trăm KB | có thể gần bằng heap |
| Xem bằng | đọc text | Eclipse MAT, VisualVM |

**3 ý phải nói:**

1. Thread dump: thread kẹt ở đâu.
2. Heap dump: object nào chiếm bộ nhớ.
3. Bật sẵn dump khi OOM.

## 1. Lấy thread dump, heap dump bằng `jcmd`

App không trả lời, CPU gần 0%, log đứng yên. Restart lúc này là mất dấu vết. Tìm pid rồi lấy dump trước:

```bash
jcmd                                     # liệt kê process Java và pid
jcmd <pid> Thread.print > threads.txt    # thread dump (hoặc jstack <pid>)
jcmd <pid> GC.heap_dump /tmp/heap.hprof  # heap dump
```

Ca treo này chỉ cần lệnh thứ hai. Chạy nó ba lần, cách nhau 5 giây.

## 2. So sánh nhiều bản thread dump

Tìm những thread đứng nguyên một dòng ở cả ba bản. Nếu cả loạt cùng chờ lấy connection DB thì pool đã cạn, và việc tiếp theo là tìm ai đang giữ connection.

`BLOCKED` là đang chờ lock, `WAITING` là chờ thread khác hoặc chờ việc. `RUNNABLE` dễ hiểu nhầm: thread có thể đang tính toán, cũng có thể đang chờ dữ liệu từ mạng.

## 3. Rủi ro khi lấy heap dump

Lúc ghi file, app đứng lại, heap càng lớn càng lâu. Trên prod nên rút máy đó khỏi load balancer trước. File chứa cả token và thông tin khách, nên giữ kín, phân tích xong thì xoá.

OOM hay tới lúc không ai trực. Bật sẵn `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps` để JVM tự ghi.

## Câu hỏi nối tiếp

- **App chạy trong Docker thì lấy thế nào?** `docker exec <container> jcmd 1 Thread.print`, image phải có `jcmd` (thuộc JDK).
- **Spring Boot có sẵn không?** Actuator có `/actuator/threaddump` và `/actuator/heapdump`. Đừng để lộ ra ngoài.
- **Bẫy:** Kết luận từ một bản thread dump rất dễ sai, vì thread có thể chỉ vừa đi ngang dòng đó.
