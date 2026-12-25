---
status: hidden
title: "Thiết kế lưu lịch hẹn tương lai và sự kiện lặp lại cho ứng dụng đa quốc gia thế nào?"
level: senior
access: pro
order: 330
subtopic: time-data
tier: extended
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
  wrong:
    - "UTC không đổi, nhưng phép đổi từ 9:00 New York sang UTC thì có thể đổi nếu luật múi giờ thay trước ngày hẹn."
    - "Offset của New York đổi theo DST và theo luật; offset cố định lúc đặt không đi theo các thay đổi đó."
    - "Giờ Việt Nam cũng chỉ là một thời điểm cố định. Luật giờ New York đổi thì nó không còn ứng với 9:00 ở đó."
---

## Trả lời ngắn

Lịch hẹn tương lai lưu **giờ địa phương + zone IANA** (như `America/New_York`) làm nguồn sự thật, **không phải instant**, vì luật múi giờ có thể đổi trước ngày hẹn. Instant chỉ là **cột tính sẵn**.

```mermaid
flowchart TD
  U["User chọn<br/>09:00 Asia/Ho_Chi_Minh"] --> S["Lưu local + zone<br/>nguồn sự thật"]
  S --> I["Cột instant tính sẵn"]
  I --> Q["Index, nhắc lịch"]
  Z["tzdata đổi"] -->|"tính lại"| I
```

**3 ý phải nói:**

1. Local + zone là nguồn sự thật.
2. Không lưu offset cố định.
3. Lịch lặp lưu luật, sinh buổi.

## 1. Vì sao không cứ lưu UTC?

Giống hẹn "9 giờ sáng ở quán quen": dù đồng hồ thành phố có đổi giờ mùa hè, bạn vẫn đến lúc 9 giờ theo đồng hồ treo tường.

Nếu đổi 9:00 New York sang UTC ngay lúc đặt, rồi nước đó đổi luật giờ mùa hè (DST), lịch sẽ lệch một giờ. Với chuyện **đã xảy ra** thì UTC đúng; với lịch **tương lai theo giờ đồng hồ** thì sai.

```sql
CREATE TABLE appointment (
  local_start timestamp NOT NULL,     -- 2027-03-10 09:00
  zone_id     text NOT NULL,          -- 'America/New_York'
  start_at    timestamptz NOT NULL,   -- tính từ hai cột trên, để index và nhắc lịch
  rrule       text);                  -- 'FREQ=WEEKLY;BYDAY=MO'
```

## 2. Những ca khó là gì?

- **Offset cố định** (`-05:00`) sai cho lịch lặp: cùng 9:00 nhưng mùa đông `-05:00`, mùa hè `-04:00`.
- **Giờ không tồn tại** khi nhảy DST (02:30): có chính sách rõ, ví dụ dời sau.
- **Cập nhật dữ liệu múi giờ** (tzdata): job tính lại `start_at` cho mọi lịch tương lai.

## 3. Sự kiện lặp lại lưu thế nào?

- Lưu **luật** (local + zone + RRULE).
- Sinh các buổi trong **cửa sổ** 90 ngày tới thành dòng có `start_at`.
- Huỷ một buổi: lưu thành dòng ngoại lệ riêng.

## Câu hỏi nối tiếp

- **API trả gì?** Cả giờ địa phương + zone (hiển thị đúng ý người đặt) và instant (để đếm ngược).
- **Ngày sinh thì sao?** `LocalDate`, không có giờ cũng không có zone.
- **Bẫy:** "Cứ lưu UTC là xong." Đúng cho quá khứ, sai cho lịch tương lai theo giờ địa phương.
