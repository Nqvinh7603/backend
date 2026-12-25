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

**`FOR UPDATE SKIP LOCKED`** khoá dòng nhưng **bỏ qua dòng người khác đang khoá** thay vì chờ, nên **nhiều worker** cùng lấy việc mà không giẫm chân nhau.

```mermaid
flowchart TD
  J["Bảng job PENDING"] --> W1["Worker 1: FOR UPDATE<br/>SKIP LOCKED LIMIT 10"]
  J --> W2["Worker 2: cùng câu"]
  W1 -->|"khoá 10 job đầu"| A["Xử lý job 1–10"]
  W2 -->|"bỏ qua dòng đã khoá"| B["Xử lý job 11–20"]
```






**3 ý phải nói:**

1. Hợp cho hàng đợi job, outbox.
2. Kết quả cố ý thiếu: không dùng để đếm.
3. Job lâu: nhận việc, commit ngay, xử lý sau.

## 1. Một worker lấy việc thế nào?

Giống quầy nhận hồ sơ có nhiều nhân viên: hồ sơ ai đang cầm thì người khác bỏ qua, lấy hồ sơ tiếp theo.

```sql
SELECT id, payload FROM job
WHERE status = 'PENDING'
ORDER BY created_at LIMIT 10
FOR UPDATE SKIP LOCKED;   -- worker khác nhận 10 việc khác
```

## 2. Cạm bẫy là gì?

- **Kết quả cố ý không đầy đủ**: không dùng để đếm hay kiểm "còn chỗ không".
- **Giữ khoá suốt lúc xử lý**: job lâu làm transaction dài.
- **Không đúng thứ tự tuyệt đối** giữa các worker.
- **Cần index** hợp với `WHERE` + `ORDER BY`.

## 3. Job chạy lâu thì làm sao?

1. Chọn việc, đặt `status = 'PROCESSING'`, `locked_until = now() + 5 phút`, **commit ngay**.
2. Xử lý ngoài transaction.
3. Một job khác thu hồi việc quá `locked_until`.

## Câu hỏi nối tiếp

- **`NOWAIT` khác gì?** Báo lỗi ngay nếu dòng bị khoá, thay vì lặng lẽ bỏ qua.
- **Sao không dùng Kafka?** Hàng đợi trong DB ghi job cùng transaction nghiệp vụ, không cần thêm hạ tầng.
- **Bẫy:** "`SKIP LOCKED` an toàn cho mọi truy vấn." Nó cố ý bỏ sót dữ liệu.
