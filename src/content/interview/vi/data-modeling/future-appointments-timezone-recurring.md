---
title: "Thiết kế lưu lịch hẹn tương lai và sự kiện lặp lại cho ứng dụng đa quốc gia thế nào?"
level: senior
access: pro
order: 330
subtopic: time-data
tags: [date-time, timezone, scheduling]
posts: [luu-ngay-gio-trong-database-va-json, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [timestamp-vs-datetime-timestamptz, java-time-api-serialization-jackson]
quiz:
  question: "Người dùng đặt lịch hẹn 9:00 sáng ngày 10/3 năm sau tại New York. Nguồn sự thật nên lưu là gì?"
  options:
    - "Instant UTC tính ngay lúc đặt, vì UTC không bao giờ đổi"
    - "Giờ địa phương kèm offset cố định `-05:00` lúc đặt"
    - "Giờ Việt Nam của người đặt, đổi sang giờ New York khi hiển thị"
    - "Giờ địa phương `09:00` + zone `America/New_York`; instant chỉ là cột tính sẵn"
  answer: 3
  why: "Luật múi giờ có thể đổi trước ngày hẹn, và 9:00 phải vẫn là 9:00 ở New York. Instant hay offset cố định tính lúc đặt sẽ lệch nếu tzdata đổi hoặc rơi vào DST."
---

## Trả lời ngắn

Nguồn sự thật của lịch hẹn tương lai là **giờ địa phương + zone id IANA**, **không phải instant**, vì luật múi giờ có thể đổi trước ngày hẹn. Instant chỉ là **cột tính sẵn**; lịch lặp thêm **RRULE**.

```mermaid
flowchart TD
  U["User chọn<br/>09:00 Asia/Ho_Chi_Minh"] --> S["Lưu local + zone<br/>nguồn sự thật"]
  S --> I["Cột instant tính sẵn"]
  I --> Q["Index, nhắc lịch"]
  Z["tzdata đổi"] -->|"tính lại"| I
```

**3 ý phải nói:**

1. Lịch tương lai lưu **local + zone** là nguồn sự thật; **instant** là cột tính sẵn, **tính lại khi tzdata đổi**.
2. Không lưu **offset cố định** cho lịch lặp; có chính sách cho **gap và overlap** (giờ không tồn tại / lặp hai lần khi DST).
3. Lặp lại: **RRULE** + sinh các buổi trong một **cửa sổ**.

## 1. Schema trông thế nào?

```sql
CREATE TABLE appointment (
  id          bigint PRIMARY KEY,
  local_start timestamp   NOT NULL,   -- 2027-03-28 09:00
  zone_id     text        NOT NULL,   -- 'Europe/Berlin'
  start_at    timestamptz NOT NULL,   -- tính từ hai cột trên
  rrule       text                    -- 'FREQ=WEEKLY;BYDAY=MO'
);
CREATE INDEX ON appointment(start_at);
```

```java
Instant startAt = ZonedDateTime.ofLocal(localStart, ZoneId.of(zoneId), null).toInstant();
```

## 2. Sao không lưu offset cố định?

Lịch 9:00 hằng tuần ở Berlin là **`+01:00` mùa đông** và **`+02:00` mùa hè**. Lưu offset hoặc instant của buổi đầu rồi cộng 7 ngày sẽ **lệch một giờ** sau khi đổi DST.

## 3. Những ca khó là gì?

| Ca | Xử lý |
|---|---|
| **Gap**: giờ không tồn tại khi nhảy DST (02:30) | Chính sách rõ ràng, ví dụ dời sau gap (mặc định của `ZonedDateTime.ofLocal`) |
| **Overlap**: giờ xuất hiện hai lần | Chọn offset sớm hơn, báo cho người dùng |
| Zone viết tắt như `EST` | Không nhận; validate bằng `ZoneId.of` |
| Cập nhật tzdata (JVM, DB) | Job tính lại `start_at` cho lịch tương lai |

## 4. Sự kiện lặp lại lưu thế nào?

- Lưu **luật** (local + zone + RRULE).
- **Sinh buổi theo cửa sổ** (ví dụ 90 ngày tới) thành dòng có `start_at`, job cuốn chiếu.
- **Ngoại lệ** (huỷ một buổi) lưu thành dòng riêng.

## Câu hỏi nối tiếp

- **API trả gì?** Cả giờ địa phương + zone (hiển thị đúng ý người đặt) và instant (để client đếm ngược).
- **Kiểu nào cho việc gì?** Đã xảy ra → instant; tương lai theo giờ đồng hồ → local + zone; ngày lịch → `LocalDate`.
- **Bẫy:** "Cứ lưu UTC là xong." Đúng cho quá khứ, sai cho lịch tương lai theo giờ địa phương.
