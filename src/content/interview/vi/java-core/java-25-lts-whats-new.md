---
title: "Java 25 LTS có gì mới so với Java 21 mà dev backend nên biết?"
level: junior
access: pro
order: 1010
subtopic: performance-upgrades
tier: extended
tags: [java-25, java-21, lts, jep]
posts: [nang-java-21-len-25, java-17-21-record-sealed-pattern-matching]
related: [java-lts-versions-and-distributions, java-8-to-21-upgrade, stream-gatherers-java-24]
quiz:
  question: "Team đang chạy Java 21, hỏi nâng lên 25 thì phải sửa gì nhiều nhất. Câu trả lời đúng nhất?"
  options:
    - "Đổi hết `javax.*` sang `jakarta.*` như khi lên Spring Boot 3"
    - "Gần như không sửa cú pháp; lợi chính ở runtime, cần kiểm cờ JVM và thư viện cũ"
    - "Viết lại thread pool vì Java 25 bỏ `ExecutorService`"
    - "Bật `--enable-preview` vì mọi tính năng mới của 25 đều là preview"
  answer: 1
  why: "Từ 21 lên 25 không có đổi namespace hay bỏ API lớn. Phần lớn lợi ích là runtime (hết pinning, AOT cache, compact headers); thứ hay gây lỗi là cờ JVM đã bỏ và thư viện dùng `sun.misc.Unsafe`."
  wrong:
    - "Đổi `javax.*` sang `jakarta.*` là việc của Jakarta EE 9 và Spring Boot 3, không liên quan tới bản JDK."
    - "`ExecutorService` vẫn còn nguyên trong Java 25; code thread pool cũ chạy tiếp không cần sửa."
    - "Các lợi ích chính ở runtime đều là tính năng chính thức, không cần `--enable-preview`."
---

## Trả lời ngắn

Java 25 (9/2025) là LTS kế tiếp 21. Code gần như không phải sửa, lợi chính ở runtime. Khởi động nhanh hơn và heap nhỏ hơn cần bật thêm cờ.

| Nhóm | Có gì (bản ra chính thức) |
| --- | --- |
| Runtime | hết pinning (24), AOT cache (24–25), compact object headers (25, mặc định tắt) |
| API | Stream Gatherers (24), ScopedValue (25), FFM API (22) |
| Ngôn ngữ | biến `_` (22), code trước `super(...)` (25), `void main()` không cần class (25) |

**3 ý phải nói:**

1. LTS: 8, 11, 17, 21, 25.
2. Lợi chính ở runtime, không ở cú pháp.
3. Structured concurrency vẫn là preview.

## 1. Virtual thread hết pinning, AOT cache và compact headers

Trên Java 21, một virtual thread chờ I/O bên trong khối `synchronized` sẽ giữ luôn thread hệ điều hành đang chạy nó, gọi là pinning. Nhiều request cùng làm vậy thì hết thread. Từ JDK 24, virtual thread nhả thread đó ra khi chờ.

Hai phần còn lại phải tự bật. AOT cache lưu class đã nạp từ một lần chạy thử, dùng với `-XX:AOTCache=app.aot` để khởi động nhanh hơn. `-XX:+UseCompactObjectHeaders` giảm header mỗi object từ 12 xuống 8 byte, có lợi khi có nhiều object nhỏ.

## 2. Biến `_` và code trước `super(...)`

```java
for (var _ : items) count++;              // biến không dùng: _ (Java 22)

Child(String s) {
    if (s.isBlank()) throw new IllegalArgumentException();
    super(s.trim());                      // kiểm tham số trước super (Java 25)
}
```

Trước Java 25, `super(...)` phải là lệnh đầu tiên trong constructor.

## 3. Cờ JVM và thư viện cần kiểm trước khi nâng

- `-Djava.security.manager` làm JVM không khởi động được, từ JDK 24.
- `-XX:+ZGenerational` bị bỏ qua, nên xoá khỏi script.
- Thư viện cũ dùng `sun.misc.Unsafe` làm JDK 24+ in cảnh báo; nên nâng thư viện.
- `StructuredTaskScope` cần `--enable-preview`, tới Java 27 vẫn vậy.

## Câu hỏi nối tiếp

- **Vì sao nhiều công ty chờ LTS?** Bản 26, 27 chỉ được vá 6 tháng, LTS được vá nhiều năm. LTS kế tiếp dự kiến là 29 (9/2027).
- **Spring Boot 4 cần Java mấy?** Tối thiểu 17, chạy tốt trên 25.
- **Bẫy:** Virtual thread hay bị kể là điểm mới của Java 25. Nó chính thức từ 21; phần mới là JDK 24 bỏ pinning do `synchronized`.
