---
title: "Thiết kế lưu lịch hẹn tương lai và sự kiện lặp lại cho ứng dụng đa quốc gia thế nào?"
level: senior
access: pro
order: 1200
tags: [date-time, timezone, scheduling]
posts: [luu-ngay-gio-trong-database-va-json, data-modeling-case-study-da-ngon-ngu-sap-xep-lich]
related: [timestamp-vs-datetime-timestamptz, java-time-api-serialization-jackson]
---

## Trả lời ngắn

Nguồn sự thật của lịch hẹn tương lai là giờ đồng hồ người dùng chọn cộng zone id IANA (`Asia/Ho_Chi_Minh`), không phải instant, vì luật timezone (DST, đổi múi giờ) có thể thay đổi trước ngày hẹn. Instant chỉ là cột tính sẵn để index, nhắc lịch và truy vấn khoảng, được tính lại khi tzdata đổi. Sự kiện lặp lại lưu giờ địa phương + zone + RRULE, rồi sinh các buổi trong một cửa sổ thành dòng có `start_at timestamptz`.

## Giải thích sâu

### Schema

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
ZonedDateTime zdt = ZonedDateTime.ofLocal(localStart, ZoneId.of(zoneId), null);
Instant startAt = zdt.toInstant();
```

### Vì sao không lưu offset cố định

Lịch hằng tuần 9:00 tại Berlin là `+01:00` mùa đông và `+02:00` mùa hè. Lưu offset hoặc instant của buổi đầu rồi cộng 7 ngày sẽ lệch một giờ sau khi đổi DST.

### Các ca khó

- **Gap** (giờ không tồn tại khi nhảy DST, 02:30): chính sách rõ ràng, ví dụ dời sau gap (hành vi mặc định của `ZonedDateTime.ofLocal`).
- **Overlap** (giờ xuất hiện hai lần): chọn offset sớm hơn, và báo cho người dùng.
- Validate zone id khi nhận (`ZoneId.of` ném lỗi); không chấp nhận viết tắt như `EST`.
- Job sau mỗi lần cập nhật tzdata (JVM và DB) tính lại `start_at` cho lịch tương lai.
- Sinh buổi lặp theo cửa sổ (ví dụ 90 ngày tới), job cuốn chiếu; ngoại lệ (huỷ một buổi) lưu thành dòng riêng.

## Mẹo trả lời / Câu hỏi nối tiếp

- API trả cả giờ địa phương + zone (để hiển thị đúng ý người đặt) và instant (để client tính đếm ngược).
- Phân biệt: thời điểm đã xảy ra → instant; thời điểm tương lai theo giờ đồng hồ → local + zone; ngày lịch → `LocalDate`.
- Ý Senior: nêu tzdata là dữ liệu thay đổi được, có quy trình cập nhật JDK/DB.
- **Hiểu lầm thường gặp:** "cứ lưu UTC là xong" — đúng cho quá khứ, sai cho lịch tương lai theo giờ địa phương.
