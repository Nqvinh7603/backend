---
title: "Vì sao java.time thay cho Date và Calendar? Dùng LocalDate, LocalDateTime, Instant thế nào?"
level: junior
access: pro
order: 810
subtopic: date-time
tags: [datetime, java-time, immutability]
posts: [datetime-timezone-cho-backend]
related: [unix-timestamp-instant-vs-localdate, zoneid-vs-offset-dst, java-immutable-class-design]
quiz:
  question: "Một `static final SimpleDateFormat` dùng chung cho mọi request. Rủi ro là gì?"
  options:
    - "Không rủi ro gì, vì field đã `final`"
    - "Ra ngày sai khi chạy song song: nó mutable, không thread-safe"
    - "Lỗi biên dịch khi dùng nó từ nhiều thread"
    - "Chỉ chậm hơn, vì mọi method của nó đã `synchronized`"
  answer: 1
  why: "`final` chỉ khoá tham chiếu; `SimpleDateFormat` giữ state bên trong nên nhiều thread cùng dùng sẽ ra kết quả sai. `DateTimeFormatter` immutable nên để `static final` an toàn."
  wrong:
    - "`final` chỉ ngăn gán lại field; object `SimpleDateFormat` vẫn sửa state bên trong mỗi lần format."
    - "Compiler không biết class nào thread-safe; code biên dịch bình thường và chỉ sai lúc chạy."
    - "Method của nó không `synchronized`, nên vấn đề là kết quả sai chứ không phải chậm."
---

## Trả lời ngắn

`Date`, `Calendar`, `SimpleDateFormat` **sửa được và không an toàn với nhiều thread**. **`java.time`** (Java 8) **không đổi được**, an toàn, dễ hiểu; code mới chỉ dùng `java.time`.

```mermaid
flowchart TD
  D["Date truyền đi chỗ khác"] -->|"bị gọi setTime"| X["giá trị của bạn đổi theo"]
  F["static SimpleDateFormat"] -->|"nhiều request cùng parse"| Y["kết quả sai ngẫu nhiên"]
  J["java.time: LocalDate, Instant"] -->|"plusDays trả object mới"| S["dùng chung an toàn"]
```

**3 ý phải nói:**

1. Ngày không giờ dùng `LocalDate`.
2. Thời điểm sự kiện như `created_at` dùng `Instant`.
3. `DateTimeFormatter` để `static final` dùng chung được.

## 1. `Date` sai ở đâu?

Giống đưa bạn cuốn lịch gốc thay vì bản copy: bạn gạch một ngày là lịch của tôi đổi theo.

- Truyền `Date` đi, chỗ khác gọi `setTime` là giá trị của bạn đổi.
- `SimpleDateFormat` dùng chung cho nhiều request cho kết quả sai ngẫu nhiên.
- Dễ nhầm: tháng 1 là `0`, `getYear()` trả năm trừ 1900.

## 2. Kiểu nào dùng khi nào?

| Kiểu | Chứa | Ví dụ |
|---|---|---|
| `LocalDate` | ngày | ngày sinh |
| `LocalTime` | giờ | giờ mở cửa 09:00 |
| `LocalDateTime` | ngày + giờ, chưa biết múi giờ | lịch hẹn |
| `Instant` | một thời điểm tuyệt đối | `created_at`, log |

## 3. Dùng API thế nào?

Mọi phép "sửa" trả object mới, object cũ giữ nguyên:

```java
LocalDate d = LocalDate.of(2024, 1, 31);
d.plusMonths(1);   // 2024-02-29 (tự về ngày cuối tháng)
d.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")); // "31/01/2024"
Instant i = legacyDate.toInstant();                // đổi từ Date cũ
```

## Câu hỏi nối tiếp

- **`created_at` có nên là `LocalDateTime`?** Không, nó không biết giờ đó ở múi giờ nào; dùng `Instant`.
- **`LocalDateTime.now()` trên server nguy hiểm gì?** Nó lấy múi giờ của máy; container UTC và máy dev +07 ra kết quả khác nhau.
- **Bẫy:** "`Instant` có múi giờ UTC." Nó không có múi giờ nào, chỉ là khi in ra thì viết dạng UTC.
