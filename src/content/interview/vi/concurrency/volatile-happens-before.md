---
title: "volatile bảo đảm gì? Happens-before và safe publication là gì?"
level: senior
access: pro
order: 140
tags: [jmm, volatile, happens-before]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-cas-atomic-classes, java-race-condition]
---

## Trả lời ngắn

`volatile` bảo đảm visibility và thứ tự: ghi vào biến volatile được mọi thread đọc sau đó nhìn thấy, và không bị sắp xếp lại qua nó. Nó không bảo đảm tính nguyên tử cho thao tác ghép như `count++`. Happens-before là quy tắc của Java Memory Model: nếu A happens-before B thì mọi thứ A ghi đều thấy được ở B. Không có quan hệ đó thì thread khác có thể thấy giá trị cũ hoặc object khởi tạo dở.

## Giải thích sâu

Các quan hệ happens-before quan trọng:
- Trong cùng một thread: theo thứ tự chương trình.
- Nhả monitor → lấy cùng monitor đó sau.
- Ghi `volatile` → đọc cùng biến đó sau.
- `Thread.start()` → mọi hành động trong thread mới; mọi hành động trong thread → `join()` trả về.
- Đặt vào collection concurrent (`ConcurrentHashMap`, `BlockingQueue`) → lấy ra; `Future` hoàn thành → `get()`.

Quan hệ này có tính bắc cầu, nên ghi field thường trước khi ghi volatile cũng được nhìn thấy:

```java
int data; volatile boolean ready;
// Thread A
data = 42; ready = true;
// Thread B
if (ready) assert data == 42; // đúng nhờ happens-before
```

Dùng `volatile` khi: cờ dừng, một writer nhiều reader, hoặc double-checked locking (field instance phải `volatile`, không thì thread khác thấy reference trước khi constructor chạy xong).

**Safe publication**: chia sẻ object sang thread khác sao cho thread đó thấy object đã khởi tạo đầy đủ. Cách an toàn: khởi tạo trong static initializer, gán vào field `volatile` hoặc `final`, đưa qua lock hoặc collection concurrent. Field `final` có bảo đảm riêng: sau khi constructor kết thúc, thread khác thấy giá trị đúng của field final, với điều kiện `this` không bị lộ ra trong constructor (đăng ký listener, khởi động thread trong constructor).

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Vì sao cần JMM khi CPU x86 khá mạnh về thứ tự?" → JIT cũng sắp xếp lại và cache giá trị vào thanh ghi; vòng `while (!stop)` không volatile có thể chạy mãi.
- Object bất biến (mọi field `final`, không lộ `this`) là cách đơn giản nhất để chia sẻ an toàn.
- **Hiểu lầm thường gặp:** volatile thay được synchronized. Nó chỉ thay được khi mỗi thao tác là một lần đọc hoặc ghi độc lập.
