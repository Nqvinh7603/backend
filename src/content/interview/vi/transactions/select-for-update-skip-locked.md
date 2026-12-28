---
title: "FOR UPDATE SKIP LOCKED dùng để làm gì và có cạm bẫy gì?"
level: mid
access: pro
order: 240
subtopic: database-locks
tier: extended
tags: [skip-locked, queue, locking]
posts: [transaction-isolation-locking, dat-ve-may-bay-giu-ghe-dong-thoi]
related: [database-deadlock-prevention, concurrent-seat-booking-no-double-sell]
quiz:
  question: "Vì sao không nên dùng `SELECT ... FOR UPDATE SKIP LOCKED` để đếm số ghế còn trống?"
  options:
    - "Nó bỏ qua dòng đang bị khoá, nên kết quả cố ý thiếu"
    - "Nó khoá cả bảng nên chặn mọi người đang đặt ghế"
    - "Nó chờ mọi khoá khác nhả rồi mới đếm, nên rất chậm"
    - "Nó đọc cả dòng chưa commit nên đếm thừa"
  answer: 0
  why: "SKIP LOCKED bỏ qua dòng người khác đang khoá thay vì chờ, nên tập kết quả cố ý không đầy đủ: hợp để chia việc cho worker, không hợp để đếm hay kiểm còn chỗ. Chờ khoá là hành vi của `FOR UPDATE` thường."
  wrong:
    - "Nó chỉ khoá các dòng nó trả về, không khoá cả bảng."
    - "Ngược lại: `SKIP LOCKED` không bao giờ chờ, gặp dòng đang bị khoá là bỏ qua luôn."
    - "Nó không đọc dữ liệu chưa commit. Sai số là đếm thiếu, vì các dòng đang bị khoá bị bỏ ra ngoài."
---

## Trả lời ngắn

Câu này khoá các dòng nó trả về và bỏ qua dòng người khác đang khoá, nên nhiều worker lấy việc cùng lúc mà không nhận trùng.

```mermaid
flowchart TD
  J["Bảng job PENDING"] --> W1["Worker 1: FOR UPDATE<br/>SKIP LOCKED LIMIT 10"]
  J --> W2["Worker 2: cùng câu"]
  W1 -->|"khoá 10 job đầu"| A["Xử lý job 1–10"]
  W2 -->|"bỏ qua dòng đã khoá"| B["Xử lý job 11–20"]
```

**3 ý phải nói:**

1. Hợp cho hàng đợi job, outbox.
2. Kết quả cố ý thiếu, đừng dùng để đếm.
3. Job lâu thì commit trước, xử lý sau.

## 1. Hai worker chia nhau bảng job

Bảng `job` có 20 dòng `PENDING`, hai worker cùng chạy câu này:

```sql
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at LIMIT 10
FOR UPDATE SKIP LOCKED;   -- worker khác nhận 10 việc khác
```

Worker 1 khoá job 1 tới 10. Worker 2 gặp mười dòng đó thì đi tiếp và lấy job 11 tới 20. Nếu chỉ có `FOR UPDATE`, worker 2 phải chờ worker 1 commit. Nên có index theo `(status, created_at)`, vì worker chạy câu này liên tục.

## 2. Vì sao không đếm ghế trống bằng `SKIP LOCKED`

Còn 5 ghế trống, 3 ghế đang bị khoá vì có khách đặt, câu truy vấn chỉ thấy 2. Ba khách kia có thể huỷ, nên con số 2 không cho biết còn bao nhiêu ghế. Thứ tự cũng không chắc: job tạo trước vẫn có thể xong sau.

## 3. Job chạy vài phút thì commit trước khi xử lý

Xử lý xong mới commit thì transaction kéo dài và giữ khoá suốt thời gian đó. Nên tách ra:

1. Chọn job, đặt `status = 'PROCESSING'` và `locked_until = now() + 5 phút`, rồi commit.
2. Xử lý ngoài transaction, xong thì đánh dấu hoàn thành.
3. Một tác vụ định kỳ trả job quá `locked_until` về `PENDING`.

Worker chạy quá 5 phút thì job có thể bị làm hai lần, nên phần xử lý phải chịu được việc chạy lại.

## Câu hỏi nối tiếp

- **`NOWAIT` khác gì?** Gặp dòng bị khoá thì báo lỗi ngay, không lặng lẽ bỏ qua.
- **Sao không dùng Kafka?** Bảng job ghi được cùng transaction với dữ liệu nghiệp vụ, không cần thêm hạ tầng.
- **Bẫy:** Thêm `SKIP LOCKED` vào câu kiểm tồn kho cho đỡ chờ. Dòng đang bị khoá biến mất, khách thấy hết hàng khi kho vẫn còn.
