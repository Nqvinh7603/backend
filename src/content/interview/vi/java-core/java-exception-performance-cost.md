---
title: "Exception trong Java có tốn chi phí không? Bạn tối ưu thế nào?"
level: senior
access: pro
order: 530
subtopic: exceptions
tags: [exceptions, performance]
posts: [exception-trong-java]
related: [java-checked-vs-unchecked-exceptions, exception-in-executor-and-async-thread, jit-compilation-and-jvm-warmup]
quiz:
  question: "Trên hot path, phần nào của exception tốn chi phí nhất?"
  options:
    - "Bước vào khối `try`, vì JVM phải ghi lại trạng thái mỗi lần"
    - "Khai báo `throws` trong chữ ký method"
    - "Khối `catch` rỗng, vì nó làm JIT ngừng tối ưu cả method"
    - "Tạo exception: constructor gọi `fillInStackTrace()`"
  answer: 3
  why: "Khối `try` không ném thì gần như miễn phí; chi phí nằm ở lúc tạo exception (chụp stack trace) và lúc log. Lỗi nghiệp vụ tần suất cao có thể tắt stack trace."
---

## Trả lời ngắn

Có, nhưng **phần đắt là tạo exception, không phải khối `try`**: constructor gọi `fillInStackTrace()` để duyệt cả call stack (stack Spring thường sâu 100–200 frame). Chỉ thành vấn đề khi **dùng exception cho luồng bình thường trên hot path**.

```mermaid
flowchart TD
  T["Khối try không ném"] -->|"gần như miễn phí"| F["Không cần lo"]
  N["new Exception"] -->|"fillInStackTrace"| S["Chụp 100–200 frame"]
  S --> U["Unwind tới catch"]
  U --> L["Log stack trace<br/>thường đắt nhất"]
```

**3 ý phải nói:**

1. Đắt ở lúc **tạo** (chụp stack trace) và lúc **log**; khối `try` không ném thì gần như miễn phí.
2. Đừng dùng exception cho **luồng bình thường trên hot path**: kiểm tra trước, trả `Optional` hoặc **kiểu kết quả**.
3. Lỗi nghiệp vụ tần suất cao: **tắt stack trace** bằng `super(msg, null, false, false)`; NPE không stack trace là do **`OmitStackTraceInFastThrow`**.

## 1. Tiền tốn vào đâu?

- **Tạo object** exception.
- **Chụp stack trace**: tỉ lệ với độ sâu stack.
- **Unwind** (tháo ngược) qua các frame tới `catch`.
- **Log stack trace** ra file: thường còn đắt hơn cả chụp.

Benchmark JMH điển hình: tạo exception có stack trace tốn vài micro giây; tắt stack trace thì nhanh hơn 1–2 bậc. Khối `try` không ném thì gần như miễn phí.

## 2. Khi nào nên tránh throw?

```java
// tệ trên đường nóng: dùng exception cho trường hợp bình thường
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }

// tốt hơn: kiểm tra trước, hoặc trả Optional / kiểu kết quả
Optional<User> findUser(long id);
```

Lỗi validation tỉ lệ cao (ví dụ 30% request) thì cân nhắc **kiểu kết quả** (`Result`, sealed interface) thay vì throw.

## 3. Tắt stack trace thế nào?

```java
public class InsufficientBalanceException extends RuntimeException {
    public InsufficientBalanceException(String msg) {
        super(msg, null, false, false);   // tắt suppression và writableStackTrace
    }
}
```

Chỉ dùng cho **lỗi nghiệp vụ đã hiểu rõ**. Lỗi kỹ thuật cần stack trace để debug.

## 4. Vì sao log production đôi khi chỉ có `NullPointerException` trống trơn?

Cờ **`-XX:+OmitStackTraceInFastThrow`** (bật mặc định): exception JVM tự ném (như NPE) lặp lại nhiều lần ở cùng một chỗ sẽ được thay bằng instance dựng sẵn, không có stack trace. Tìm log **lần đầu** xuất hiện, hoặc tắt cờ khi điều tra.

## Câu hỏi nối tiếp

- **Có nên tối ưu ngay không?** Đo trước. Request gọi DB/HTTP vài ms thì vài micro giây cho exception không đáng kể; log stack trace dồn dập mới làm nghẽn I/O.
- **Log exception thế nào?** Mỗi exception một lần, ở tầng xử lý cuối, kèm correlation ID.
- **Bẫy:** "Bọc code trong `try` làm chậm." Chi phí nằm ở lúc ném, không ở khối `try`.
