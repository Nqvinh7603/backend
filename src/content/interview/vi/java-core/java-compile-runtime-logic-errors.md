---
title: "Lỗi biên dịch, lỗi runtime và lỗi logic khác nhau thế nào? Loại nào nguy hiểm nhất?"
level: junior
access: free
order: 20
tags: [errors, basics]
posts: [hello-world-va-ba-loai-loi-java]
related: [jdk-jre-jvm-and-how-java-runs, java-checked-vs-unchecked-exceptions]
---

## Trả lời ngắn

Lỗi biên dịch do `javac` phát hiện (sai cú pháp, sai kiểu, thiếu import) nên chương trình không chạy được. Lỗi runtime xảy ra khi đang chạy và ném exception như `NullPointerException`, `ArrayIndexOutOfBoundsException`. Lỗi logic thì chương trình chạy bình thường nhưng ra kết quả sai. Lỗi logic nguy hiểm nhất vì không có tín hiệu nào báo, nó có thể lặng lẽ tính sai tiền hay ghi sai dữ liệu nhiều tuần.

## Giải thích sâu

| Loại | Ai phát hiện | Ví dụ | Cách phòng |
|---|---|---|---|
| Compile-time | `javac`, IDE | `int x = "a";`, thiếu `;` | Kiểu tĩnh, IDE, CI build |
| Runtime | JVM ném exception | `arr[5]` với mảng 3 phần tử, chia nguyên cho 0 | Validate input, xử lý exception, test |
| Logic | Con người, test, monitoring | `7 / 2` ra `3` khi cần `3.5`, `<=` thay vì `<` | Unit test, code review, assertion, metric nghiệp vụ |

```java
int total = 0;
for (int i = 1; i < 10; i++) total += i; // muốn cộng 1..10 nhưng thiếu 10: lỗi logic
System.out.println(total);               // 45, không có exception nào
```

Nguyên tắc: đẩy lỗi về càng sớm càng tốt. Lỗi biên dịch rẻ nhất (sửa ngay trong IDE), lỗi runtime có stack trace để lần, lỗi logic đắt nhất vì thường phát hiện muộn, khi dữ liệu đã hỏng. Vì thế backend tốt tận dụng hệ thống kiểu (enum thay cho String, record, sealed type) để biến lỗi logic thành lỗi biên dịch, và viết test theo nghiệp vụ để bắt phần còn lại.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: nêu hướng "shift left", dùng kiểu để compiler bắt lỗi thay vì chờ runtime.
- Hỏi tiếp: "`Error` như `OutOfMemoryError` thuộc loại nào?" → runtime, nhưng là lỗi môi trường JVM, thường không nên catch.
- Ý Senior: lỗi logic ở production được phát hiện bằng metric nghiệp vụ (tổng tiền đối soát lệch, tỉ lệ đơn lỗi tăng), không chỉ bằng log exception.
- **Hiểu lầm thường gặp:** "Code biên dịch được và không ném exception là đúng". Test mới chứng minh hành vi đúng.
