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
  why: "Từ 21 lên 25 không có đổi namespace hay bỏ API lớn. Phần lớn lợi ích là runtime (hết pinning, AOT cache, compact headers); thứ hay vỡ là cờ JVM đã bỏ và thư viện dùng `sun.misc.Unsafe`."
  wrong:
    - "Đổi `javax.*` sang `jakarta.*` là việc của Jakarta EE 9 và Spring Boot 3, không liên quan tới bản JDK."
    - "`ExecutorService` vẫn còn nguyên trong Java 25; code thread pool cũ chạy tiếp không cần sửa."
    - "Các lợi ích chính ở runtime đều là tính năng chính thức, không cần `--enable-preview`."
---

## Trả lời ngắn

Java 25 (9/2025) là **LTS kế tiếp 21**. Code gần như không phải sửa; lợi chính ở **runtime**: hết pinning; khởi động nhanh hơn và heap nhỏ hơn **khi bật thêm cờ**.

| Nhóm | Có gì (bản ra chính thức) |
| --- | --- |
| Runtime | hết pinning (24), AOT cache (24–25), compact object headers (25, mặc định tắt) |
| API | Stream Gatherers (24), ScopedValue (25), FFM API (22) |
| Ngôn ngữ | biến `_` (22), code trước `super(...)` (25), `void main()` không cần class (25) |

**3 ý phải nói:**

1. LTS: 8, 11, 17, 21, 25.
2. Lợi chính ở runtime, không ở cú pháp.
3. Structured concurrency vẫn là preview.

## 1. Thay đổi ngôn ngữ trông thế nào?

Giống điện thoại lên đời: máy nhanh hơn, pin lâu hơn, vài phím tắt mới.

```java
for (var _ : items) count++;              // biến không dùng: _ (Java 22)

Child(String s) {
    if (s.isBlank()) throw new IllegalArgumentException();
    super(s.trim());                      // kiểm tham số trước super (Java 25)
}
```

## 2. Nâng lên thì vỡ ở đâu?

- **Cờ JVM cũ**: `-XX:+ZGenerational` bị bỏ qua; `-Djava.security.manager` làm JVM **không khởi động** (từ 24).
- **Thư viện cũ** gọi `sun.misc.Unsafe`: JDK 24+ in cảnh báo; nâng thư viện.
- **Preview**: `StructuredTaskScope` cần `--enable-preview`, tới Java 27 vẫn vậy.

## Câu hỏi nối tiếp

- **Vì sao chờ LTS?** Bản không LTS (26, 27) chỉ được vá 6 tháng; LTS được vá nhiều năm. LTS kế tiếp dự kiến là 29 (9/2027).
- **Spring Boot 4 cần Java mấy?** Tối thiểu 17, chạy tốt trên 25.
- **Bẫy:** "Java 25 thêm virtual thread." Virtual thread chính thức từ 21; JDK 24 bỏ pinning do `synchronized`.
