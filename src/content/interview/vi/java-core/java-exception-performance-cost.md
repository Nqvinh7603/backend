---
title: "Exception trong Java có tốn chi phí không? Bạn tối ưu thế nào?"
level: senior
access: pro
order: 310
tags: [exceptions, performance]
posts: [exception-trong-java]
related: [java-checked-vs-unchecked-exceptions, exception-in-executor-and-async-thread, jit-compilation-and-jvm-warmup]
---

## Trả lời ngắn

Có, phần đắt nhất là tạo exception chứ không phải `try`: constructor gọi `fillInStackTrace()` để duyệt toàn bộ call stack, mà stack của ứng dụng Spring thường sâu 100–200 frame. Khối `try` không ném thì gần như miễn phí. Chi phí thường chỉ thành vấn đề khi dùng exception cho luồng điều khiển bình thường trên đường nóng; cách tối ưu là không dùng exception cho trường hợp dự kiến, và với exception nghiệp vụ tần suất cao thì có thể tắt stack trace.

## Giải thích sâu

Chi phí gồm: tạo object, chụp stack trace (tỉ lệ với độ sâu stack), unwind qua các frame tới `catch`, và thường là log stack trace ra file, việc này còn đắt hơn cả chụp. Benchmark JMH điển hình: tạo exception có stack trace tốn vài micro giây, nhanh hơn 1–2 bậc khi tắt stack trace.

```java
// tệ: dùng exception cho trường hợp bình thường
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }

// tốt hơn trên đường nóng: kiểm tra trước, hoặc trả Optional/kết quả
Optional<User> findUser(long id);

// exception nghiệp vụ tần suất cao, không cần stack trace
public class InsufficientBalanceException extends RuntimeException {
    public InsufficientBalanceException(String msg) {
        super(msg, null, false, false);   // tắt suppression và writableStackTrace
    }
}
```

JVM cũng có tối ưu `-XX:+OmitStackTraceInFastThrow`: các exception JVM tự ném như NPE ở cùng một chỗ lặp lại nhiều lần sẽ được thay bằng instance dựng sẵn không có stack trace. Đó là lý do log production đôi khi chỉ còn `java.lang.NullPointerException` trống trơn; tìm log lần đầu xuất hiện, hoặc tắt cờ khi điều tra.

Quy tắc thực tế: exception cho tình huống bất thường, lỗi validation có tỉ lệ cao (ví dụ 30% request) thì cân nhắc kiểu kết quả (`Result`, sealed interface) thay vì throw.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: đo trước khi tối ưu; trong một request có gọi DB/HTTP vài ms, vài micro giây cho exception thường không đáng kể, còn log stack trace dồn dập mới làm nghẽn I/O.
- Exception không stack trace khó debug; chỉ dùng cho lỗi nghiệp vụ đã hiểu rõ, không dùng cho lỗi kỹ thuật.
- Log mỗi exception một lần, ở tầng xử lý cuối, có correlation ID.
- **Hiểu lầm thường gặp:** "Bọc code trong `try` làm chậm". Chi phí nằm ở lúc ném, không phải ở khối `try`.
