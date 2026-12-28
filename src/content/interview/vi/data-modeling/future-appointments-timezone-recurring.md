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

Lưu giờ địa phương kèm zone IANA (như `America/New_York`) làm nguồn sự thật, vì luật múi giờ có thể đổi trước ngày hẹn. Instant chỉ là cột tính sẵn.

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

## 1. Lưu UTC làm lịch hẹn lệch khi luật múi giờ đổi

9:00 ngày 10/3/2027 ở New York, tính theo luật hiện tại, là 14:00 UTC. Giả sử bạn chỉ lưu 14:00 UTC, rồi Mỹ đổi luật và New York dùng `-04:00` vào hôm đó. Ứng dụng sẽ hiện 10:00, trong khi khách vẫn tới lúc 9:00.

Vì vậy bảng giữ đúng thứ khách đã chọn, còn `start_at` tính ra từ đó:

```sql
CREATE TABLE appointment (
  local_start timestamp NOT NULL,     -- 2027-03-10 09:00
  zone_id     text NOT NULL,          -- 'America/New_York'
  start_at    timestamptz NOT NULL,   -- tính từ hai cột trên, để index và nhắc lịch
  rrule       text);                  -- 'FREQ=WEEKLY;BYDAY=MO'
```

Việc đã xảy ra, như giờ tạo đơn, thì lưu UTC là đúng.

## 2. Offset cố định, giờ bị bỏ qua và tzdata mới

New York dùng `-05:00` mùa đông và `-04:00` mùa hè (DST). Lịch 9:00 hằng tuần mà lưu kèm `-05:00` thì sang mùa hè sẽ lệch một giờ.

Đêm chuyển sang giờ mùa hè, đồng hồ nhảy từ 02:00 lên 03:00 nên 02:30 không tồn tại. Chọn sẵn quy tắc, ví dụ dời ra sau một giờ. Khi cập nhật tzdata, chạy job tính lại `start_at` cho lịch tương lai.

## 3. Sự kiện lặp lại lưu RRULE và sinh trước 90 ngày

Lịch họp hằng tuần có thể không có ngày kết thúc, nên lưu luật lặp: giờ địa phương, zone và RRULE. Một job sinh các buổi trong 90 ngày tới, mỗi buổi một dòng có `start_at`.

Khách huỷ một buổi thì lưu một dòng ngoại lệ cho ngày đó.

## Câu hỏi nối tiếp

- **API trả gì?** Giờ địa phương kèm zone để hiển thị, và instant để đếm ngược.
- **Ngày sinh lưu thế nào?** `LocalDate`, không có giờ và không có zone.
- **Bẫy:** Áp quy tắc "luôn lưu UTC" cho cả lịch tương lai. Lịch hẹn sẽ sai giờ khi luật múi giờ đổi.
