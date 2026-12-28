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

`Date`, `Calendar`, `SimpleDateFormat` sửa được và không an toàn với nhiều thread. Các kiểu `java.time` (Java 8) không đổi được nên code mới dùng chúng.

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

## 1. `Date` và `SimpleDateFormat` dễ sai vì sửa được

Đơn hàng giữ hạn giao trong một `Date`. Hàm gửi nhắc nhở nhận chính object đó, gọi `setTime` để lùi một ngày, thế là hạn trong đơn cũng lùi theo.

`SimpleDateFormat` còn khó tìm hơn. Để nó `static` cho mọi request dùng chung thì lâu lâu lại ra một ngày sai, vì các thread ghi đè trạng thái bên trong của nhau. API cũ cũng dễ nhầm: tháng 1 là `0`, `getYear()` trả năm trừ 1900.

## 2. Chọn kiểu `java.time` theo dữ liệu

| Kiểu | Chứa | Ví dụ |
|---|---|---|
| `LocalDate` | ngày | ngày sinh |
| `LocalTime` | giờ | giờ mở cửa 09:00 |
| `LocalDateTime` | ngày + giờ, chưa biết múi giờ | lịch hẹn |
| `Instant` | một thời điểm tuyệt đối | `created_at`, log |

## 3. `plusMonths` khi cộng một tháng vào 31/01

Tháng 2 không có ngày 31 nên `plusMonths` lùi về ngày cuối tháng. Kết quả là object mới, còn `d` vẫn là 31/01.

```java
LocalDate d = LocalDate.of(2024, 1, 31);
d.plusMonths(1);   // 2024-02-29 (tự về ngày cuối tháng)
d.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")); // "31/01/2024"
Instant i = legacyDate.toInstant();                // đổi từ Date cũ
```

Gặp thư viện cũ còn trả `Date` thì đổi sang `Instant` ngay chỗ nhận, để phần code còn lại không phải biết tới nó.

## Câu hỏi nối tiếp

- **`created_at` có nên là `LocalDateTime`?** Không, nó không biết giờ đó ở múi giờ nào; dùng `Instant`.
- **`Instant` có múi giờ không?** Không. Nó chỉ là một điểm trên trục thời gian, lúc in ra thì viết theo UTC.
- **Bẫy:** `LocalDateTime.now()` lấy múi giờ của máy. Máy dev +07 chạy đúng, lên container UTC thì mọi giờ lệch 7 tiếng.
