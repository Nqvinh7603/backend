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

**Thread dump** chụp **mọi thread đang làm gì**: dùng khi app **treo, chậm, CPU cao**. **Heap dump** chụp **mọi object trong heap**: dùng khi **đầy bộ nhớ, nghi leak**. Cả hai lấy bằng `jcmd`.

| | Thread dump | Heap dump |
|---|---|---|
| Chụp gì | stack trace từng thread | mọi object trong heap |
| Khi nào | treo, chậm, CPU cao | OOM, nghi leak |
| Kích thước | vài trăm KB | gần bằng heap |
| Xem bằng | đọc text | Eclipse MAT, VisualVM |

**3 ý phải nói:**

1. Thread dump: thread kẹt ở đâu.
2. Heap dump: object nào chiếm bộ nhớ.
3. Bật sẵn dump khi OOM.

## 1. Lấy bằng lệnh nào?

Thread dump như ảnh chụp mọi nhân viên đang làm gì lúc 10 giờ; heap dump như kiểm kê toàn bộ hàng trong kho.

```bash
jcmd                                     # liệt kê process Java và pid
jcmd <pid> Thread.print > threads.txt    # thread dump (hoặc jstack <pid>)
jcmd <pid> GC.heap_dump /tmp/heap.hprof  # heap dump
```

## 2. Đọc thread dump thế nào?

- Lấy **3 lần, cách nhau ~5 giây**: thread đứng yên một chỗ qua cả 3 lần là chỗ kẹt.
- `BLOCKED`: chờ lock; `WAITING`: chờ thread khác hoặc chờ việc; `RUNNABLE`: đang chạy hoặc đang chờ I/O mạng.
- Nhiều thread cùng kẹt một dòng (ví dụ chờ connection DB) là manh mối chính.

## 3. Heap dump cần lưu ý gì?

- Lúc lấy, app **dừng** vài giây tới vài chục giây; file to gần bằng heap.
- Chứa dữ liệu thật (mật khẩu, token, thông tin khách): giữ kín, xoá sau khi phân tích.
- Bật sẵn `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps` để có dump ngay lúc OOM.

## Câu hỏi nối tiếp

- **App chạy trong Docker thì lấy thế nào?** `docker exec <container> jcmd 1 Thread.print`; image phải có JDK (có `jcmd`).
- **Spring Boot có sẵn không?** Actuator có `/actuator/threaddump` và `/actuator/heapdump`; phải bảo vệ, đừng mở public.
- **Bẫy:** "Một thread dump là đủ." Một lần chỉ là một khoảnh khắc; so nhiều lần mới biết thread kẹt hay chỉ đi ngang.
