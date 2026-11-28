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

**Lỗi biên dịch** do `javac` bắt, chương trình chưa chạy được. **Lỗi runtime** ném exception khi đang chạy. **Lỗi logic** thì chạy bình thường nhưng **ra kết quả sai**. Lỗi logic nguy hiểm nhất vì **không có tín hiệu nào báo**: có thể tính sai tiền nhiều tuần mà không ai biết.

## 1. Ba loại lỗi khác nhau thế nào?

| Loại | Ai phát hiện | Ví dụ | Cách phòng |
|---|---|---|---|
| Compile-time | `javac`, IDE | `int x = "a";`, thiếu `;`, thiếu import | Kiểu tĩnh, IDE, CI build |
| Runtime | JVM ném exception | `arr[5]` với mảng 3 phần tử, chia nguyên cho 0 | Validate input, xử lý exception, test |
| Logic | Con người, test, monitoring | `7 / 2` ra `3` khi cần `3.5`, `<=` thay vì `<` | Unit test, review, assertion, metric nghiệp vụ |

## 2. Lỗi logic trông thế nào?

```java
int total = 0;
for (int i = 1; i < 10; i++) total += i;  // muốn cộng 1..10 nhưng thiếu 10
System.out.println(total);                // 45, không có exception nào
```

Không đỏ, không stack trace, chỉ là con số sai.

## 3. Vì sao lỗi càng muộn càng đắt?

- **Biên dịch**: rẻ nhất, IDE báo ngay.
- **Runtime**: có stack trace để lần theo.
- **Logic**: thường lộ muộn, khi dữ liệu đã hỏng và phải sửa dữ liệu.

Nguyên tắc **shift left** (đẩy việc bắt lỗi về sớm): dùng hệ thống kiểu (enum thay `String`, record, sealed type) để biến lỗi logic thành lỗi biên dịch, rồi viết test theo nghiệp vụ cho phần còn lại.

## Tóm tắt

- Biên dịch: `javac` bắt. Runtime: exception. Logic: kết quả sai, im lặng.
- Lỗi logic nguy hiểm nhất vì không có tín hiệu.
- Bắt lỗi càng sớm càng rẻ: dùng kiểu để compiler làm thay.
- Test chứng minh hành vi đúng; biên dịch được thì chưa đủ.

## Câu hỏi nối tiếp

- **`OutOfMemoryError` thuộc loại nào?** Runtime, nhưng là lỗi môi trường JVM (`Error`), thường không nên catch.
- **Phát hiện lỗi logic trên production bằng gì?** Metric nghiệp vụ: tổng tiền đối soát lệch, tỉ lệ đơn lỗi tăng; không chỉ dựa vào log exception.
- **Bẫy:** "Biên dịch được và không ném exception là đúng." Chỉ test mới chứng minh hành vi đúng.
