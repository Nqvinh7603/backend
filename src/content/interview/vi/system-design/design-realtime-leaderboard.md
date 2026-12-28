---
status: hidden
title: "Thiết kế bảng xếp hạng thời gian thực cho 10 triệu người chơi: top 100 và hạng của tôi?"
level: senior
access: pro
order: 620
subtopic: deep-designs
tags: [leaderboard, redis, sorted-set, ranking]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-latency-hot-key-big-key, design-ticket-flash-sale-no-oversell]
quiz:
  question: "Bảng xếp hạng dùng Redis sorted set. Hai người cùng 900 điểm; muốn ai đạt trước xếp trên. Làm thế nào?"
  options:
    - "Để Redis tự xếp theo thời gian ghi vào"
    - "Sắp lại theo thời gian ở Java sau khi lấy top 100"
    - "Lưu thời gian đạt điểm thành một sorted set thứ hai"
    - "Gộp điểm và thời gian vào một score: điểm × 10^10 + (MAX − thời gian)"
  answer: 3
  why: "Bằng score thì Redis xếp theo thứ tự chữ của member, không theo thời gian. Gộp thời gian vào phần thấp của score cho thứ tự đúng ngay trong Redis, kể cả khi hỏi hạng của một người."
  wrong:
    - "Bằng score thì Redis xếp theo thứ tự chữ của member, không nhớ ai được ghi trước."
    - "Chỉ sửa được trong 100 người đã lấy. Hạng của một người hỏi từ Redis vẫn sai, và nhóm bằng điểm có thể bị cắt ở mốc 100."
    - "Redis không xếp một sorted set theo set khác. Vẫn phải ghép hai set ở ứng dụng, và hạng vẫn sai khi bằng điểm."
---

## Trả lời ngắn

Dùng Redis sorted set, tập hợp luôn được sắp theo điểm. DB giữ lịch sử điểm.

| Câu hỏi | Lệnh | Chi phí |
| --- | --- | --- |
| Cộng điểm | `ZINCRBY lb 50 u42` | O(log N) |
| Top 100 | `ZRANGE lb 0 99 REV` | O(log N + 100) |
| Hạng của tôi | `ZREVRANK lb u42` | O(log N) |

**3 ý phải nói:**

1. Sorted set trả top và hạng trong mili giây.
2. Bằng điểm: gộp thời gian vào score.
3. DB là nguồn sự thật, Redis dựng lại được.

## 1. `COUNT(*)` để tính hạng phải đếm mọi người đứng trên

Câu `SELECT COUNT(*) FROM player WHERE score > 900` tính được hạng. Nhưng với người đứng thứ 5 triệu, database phải đếm gần 5 triệu dòng mỗi lần họ mở app, kể cả khi `score` có index.

Sorted set giữ sẵn thứ tự nên `ZREVRANK` ra hạng rất nhanh, tính từ 0.

## 2. Xếp người đạt điểm trước lên trên khi bằng điểm

Hai người cùng 900 điểm thì Redis xếp theo thứ tự chữ của member. Gộp thời gian vào score: `điểm × 10^10 + (MAX − thời gian)`, thời gian tính bằng giây. Người đạt sớm có phần đuôi lớn hơn nên đứng trên.

Score là số double, chỉ chính xác tới 2^53, nên công thức này chịu được khoảng 900.000 điểm. Mỗi lần cộng điểm phải tính lại cả score rồi `ZADD` thay cho `ZINCRBY`.

## 3. Bộ nhớ khoảng 1 GB và cách chia bảng theo mùa, theo vùng

10 triệu member, mỗi member khoảng 100 byte, vừa một node Redis. Bảng tuần hay vùng dùng key riêng như `lb:2026-w50`, `lb:vn`, đặt TTL khi mùa kết thúc. Nhiều node thì chia theo vùng, gộp top 100 từng vùng ra top toàn cầu.

## Câu hỏi nối tiếp

- **Redis mất dữ liệu thì sao?** Dựng lại từ bảng điểm trong DB.
- **Người hạng 5 triệu có cần số chính xác không?** Không, hiện "top 50%" là đủ.
- **Bẫy:** Cache kết quả `ORDER BY` chỉ đỡ được top 100 và cũ rất nhanh. Hạng từng người vẫn phải đếm lại.
