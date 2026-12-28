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

Có tốn, chủ yếu ở lúc tạo exception (chụp stack trace) và lúc ghi log. Khối `try` không ném lỗi thì gần như miễn phí.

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

## 1. `fillInStackTrace()` ghi lại cả chuỗi lời gọi

Khi chạy `new InsufficientBalanceException(...)`, constructor của `Throwable` gọi `fillInStackTrace()`. Method này đi qua từng frame đang có trên stack để ghi lại. Một request trong ứng dụng Spring qua filter, proxy, controller có thể sâu 100–200 frame, nên stack càng sâu thì tạo exception càng lâu.

Sau đó `log.error("...", e)` biến từng ấy frame thành chữ rồi ghi ra ngoài, và bước này thường còn đắt hơn. Lỗi nào cũng log ở nhiều tầng thì tốn gấp bấy nhiêu lần.

## 2. Dữ liệu sai thường xuyên thì kiểm tra trước, đừng ném

File import có nhiều ô trống ở cột số sẽ tạo ra từng ấy `NumberFormatException` nếu viết như dòng đầu.

```java
// tệ: lỗi xảy ra thường xuyên trên đường chạy nhiều
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }
// tốt hơn: kiểm tra trước, hoặc trả Optional
Optional<User> findUser(long id);
```

Lỗi hiếm gặp thì cứ ném, vì code dễ đọc đáng giá hơn vài micro giây.

## 3. Tắt stack trace cho lỗi nghiệp vụ

Tham số cuối của constructor dưới đây là `writableStackTrace`. Truyền `false` thì Java bỏ qua bước chụp stack.

```java
class InsufficientBalanceException extends RuntimeException {
    InsufficientBalanceException(String msg) { super(msg, null, false, false); }
}
```

Chỉ làm vậy khi thông báo lỗi đã đủ để hiểu chuyện gì xảy ra. Lỗi kỹ thuật vẫn cần stack trace để tìm bug.

## Câu hỏi nối tiếp

- **Có nên tối ưu ngay không?** Đo trước. Request chờ database vài ms thì vài micro giây cho exception không đáng kể.
- **Vì sao log đôi khi chỉ có `NullPointerException` trống?** JVM bỏ stack trace khi cùng một lỗi lặp lại nhiều lần ở code đã được JIT biên dịch. Tìm lần xuất hiện đầu tiên trong log.
- **Bẫy:** Gỡ `try` khỏi vòng lặp để code nhanh hơn thì gần như không được gì, vì chi phí nằm ở lúc ném. Hãy giảm số lần ném.
