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

Dùng **Redis sorted set** (tập có điểm, luôn sắp sẵn): cộng điểm, lấy top, lấy hạng đều **O(log N)**. DB giữ lịch sử điểm.

| Câu hỏi | Lệnh | Chi phí |
| --- | --- | --- |
| Cộng điểm | `ZINCRBY lb 50 u42` | O(log N) |
| Top 100 | `ZREVRANGE lb 0 99` | O(log N + 100) |
| Hạng của tôi | `ZREVRANK lb u42` | O(log N) |

**3 ý phải nói:**

1. Sorted set trả top và hạng trong mili giây.
2. Bằng điểm: gộp thời gian vào score.
3. DB là nguồn sự thật, Redis dựng lại được.

## 1. Vì sao không `ORDER BY score` trong SQL?

Giống bảng điểm thi đấu: hỏi "tôi hạng mấy" mà phải đếm tay mọi người phía trên. `COUNT(*) WHERE score > ?` trên 10 triệu dòng, mỗi lần mở app, quá đắt. Sorted set giữ thứ tự sẵn nên hỏi hạng chỉ là đi xuống cây.

## 2. Ước lượng và bộ nhớ?

- 10 triệu member × ~100 byte ≈ **1 GB RAM**: một node Redis chứa được.
- 50k lượt cộng điểm mỗi giây: một node chịu được; nhiều hơn thì gom điểm theo lô 1 giây.

## 3. Bảng theo tuần, theo vùng?

- Key riêng: `lb:2026-w50`, `lb:vn`; đặt TTL khi mùa kết thúc.
- Bảng quá lớn: chia theo vùng, top toàn cầu = gộp top 100 của từng vùng.

## Câu hỏi nối tiếp

- **Redis mất dữ liệu?** Dựng lại từ bảng điểm trong DB hoặc từ log sự kiện.
- **Người hạng 5 triệu cần chính xác?** Không; hiện "top 50%" là đủ, chính xác chỉ cần ở top.
- **Score gộp có giới hạn gì?** Score là double, chỉ chính xác tới 2^53; cộng điểm phải tính lại cả score rồi `ZADD`, không `ZINCRBY` thẳng.
- **Bẫy:** "Cache kết quả `ORDER BY` là đủ." Điểm đổi liên tục, cache cũ ngay.
