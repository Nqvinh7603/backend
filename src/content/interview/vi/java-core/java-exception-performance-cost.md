---
title: "Exception trong Java có tốn chi phí không? Bạn tối ưu thế nào?"
level: senior
access: pro_only
order: 530
subtopic: exceptions
tier: extended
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
  wrong:
    - "JVM chỉ tra bảng exception khi có lỗi ném ra; vào `try` không tốn thêm lệnh nào."
    - "`throws` chỉ là thông tin cho compiler kiểm tra, không sinh ra lệnh nào lúc chạy."
    - "`catch` rỗng là thói quen xấu vì nuốt lỗi, nhưng JIT vẫn tối ưu method như thường."
---

## Trả lời ngắn

Có tốn, nhưng **phần đắt là lúc tạo exception** và ghi log. **Khối `try` không ném lỗi thì gần như miễn phí**.

```mermaid
flowchart TD
  T["Khối try không ném"] -->|"gần như miễn phí"| F["Không cần lo"]
  N["new Exception"] -->|"fillInStackTrace"| S["Chụp 100–200 frame"]
  S --> U["Unwind tới catch"]
  U --> L["Log stack trace<br/>thường đắt nhất"]
```

**3 ý phải nói:**

1. Đừng dùng exception cho luồng bình thường.
2. Trường hợp "không có" thì trả `Optional`.
3. Lỗi nghiệp vụ xảy ra nhiều có thể tắt stack trace.

## 1. Tiền tốn vào đâu?

Giống chụp ảnh hiện trường: mỗi lần ném lỗi, Java ghi lại toàn bộ đường đi của lời gọi (stack trace), có khi 100–200 tầng với Spring.

- Tạo exception và chụp stack trace.
- Ghi stack trace ra log, thường còn đắt hơn.

## 2. Khi nào nên tránh ném lỗi?

```java
// tệ: lỗi xảy ra thường xuyên trên đường chạy nhiều
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }
// tốt hơn: kiểm tra trước, hoặc trả Optional
Optional<User> findUser(long id);
```

## 3. Tắt stack trace thế nào?

```java
class InsufficientBalanceException extends RuntimeException {
    InsufficientBalanceException(String msg) { super(msg, null, false, false); }
}
```

Chỉ dùng cho lỗi nghiệp vụ đã hiểu rõ; lỗi kỹ thuật cần stack trace để tìm bug.

## Câu hỏi nối tiếp

- **Có nên tối ưu ngay không?** Đo trước: request gọi database mất vài ms thì vài micro giây cho exception không đáng kể.
- **Vì sao log đôi khi chỉ có `NullPointerException` trống?** JVM bỏ stack trace khi cùng lỗi lặp lại nhiều lần; tìm log của lần đầu tiên.
- **Bẫy:** "Bọc code trong `try` làm chậm." Chi phí nằm ở lúc ném, không ở khối `try`.
