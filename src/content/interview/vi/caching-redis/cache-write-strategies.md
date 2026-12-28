---
title: "Read-through, write-through, write-back và write-around khác nhau thế nào?"
level: mid
access: pro
order: 170
subtopic: cache-basics
tags: [write-through, write-back, cache-patterns]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-invalidation-delete-vs-update, redis-counters-at-scale]
quiz:
  question: "Hệ thống đếm lượt xem ghi rất nhiều và chấp nhận mất vài giây số liệu nếu cache gặp sự cố. Chiến lược ghi nào hợp nhất?"
  options:
    - "Write-back: ghi vào cache, flush xuống DB theo lô"
    - "Write-through: ghi cache và DB đồng bộ mỗi lần"
    - "Write-around: ghi thẳng DB, bỏ qua cache"
    - "Read-through: cache tự nạp từ DB khi miss"
  answer: 0
  why: "Write-back gộp nhiều lần ghi thành lô, đổi lại có thể mất phần chưa flush, hợp với đếm view. Write-through vẫn ghi DB mỗi lần nên không giảm tải ghi, còn read-through là chiến lược đọc."
  wrong:
    - "Write-through vẫn ghi DB ở mỗi lượt xem, nên DB nhận toàn bộ tải ghi. Nó hợp khi không được mất dữ liệu."
    - "Write-around đẩy mọi lượt xem thẳng xuống DB, đúng cái tải ghi đang muốn tránh."
    - "Read-through là chiến lược đọc: nó nói cache nạp dữ liệu thế nào khi miss, không nói gì về cách ghi."
---

## Trả lời ngắn

Write-through ghi cache và DB cùng lúc. Write-back chỉ ghi cache, DB cập nhật theo lô sau. Write-around ghi thẳng DB, bỏ qua cache. Read-through: cache tự nạp DB khi miss.

```mermaid
flowchart TD
  Q{"Ghi rất nhiều,<br/>chịu mất một ít?"} -->|"có"| WB["Write-back"]
  Q -->|"không"| R{"Đọc lại ngay sau ghi?"}
  R -->|"luôn luôn"| WT["Write-through"]
  R -->|"hiếm khi"| WA["Write-around"]
  R -->|"mặc định"| CA["Cache-aside, xoá key"]
```

**3 ý phải nói:**

1. Write-back nhanh nhất nhưng có thể mất dữ liệu.
2. Write-through vẫn có thể lệch DB.
3. Với Redis, mặc định là cache-aside.

## 1. Write-through và write-back khi đếm lượt xem

Một bài viết có 1.000 lượt xem trong 5 giây. Ghi theo kiểu write-through thì mỗi lượt xem là một lần ghi cache cộng một câu `UPDATE`, DB chạy đủ 1.000 câu. Write-back cộng dồn trong Redis, tới giây thứ 5 mới chạy một câu `UPDATE ... SET views = views + 1000`.

Đổi lại, Redis chết trước lúc đẩy xuống thì phần đang cộng dồn mất luôn. Lượt xem hay số liệu analytics chịu được chuyện đó.

## 2. Khi nào dùng write-through, khi nào dùng write-around

Dữ liệu ghi xong luôn có người đọc lại ngay thì write-through hợp: cấu hình hệ thống sửa một lần, mọi request đều đọc. Cái giá là phải ghi hai nơi, và cache giữ cả thứ chẳng ai đọc.

Log thì ngược lại, ghi nhiều mà hiếm khi mở ra. Cho nó đi thẳng xuống DB (write-around), ai cần đọc thì chịu một lần miss.

## 3. Redis không tự nạp từ DB: dùng cache-aside

Redis chỉ trả về nil khi miss. Muốn cache tự nạp thì cần một lớp biết gọi DB, ví dụ `LoadingCache` của Caffeine chạy trong app. Dùng Redis thì code của bạn tự đọc DB khi miss và xoá key khi ghi, tức cache-aside. Cứ bắt đầu từ cách này.

## Câu hỏi nối tiếp

- **Ví dụ cho từng chiến lược?** Write-back cho counter, write-around cho log, write-through cho cấu hình đọc rất nhiều.
- **Write-back làm sao không mất dữ liệu?** Đẩy sự kiện vào Kafka để consumer ghi DB.
- **Bẫy:** Tin rằng write-through thì cache và DB luôn khớp. Hai lần ghi không chung transaction, một bên lỗi giữa chừng là lệch.
