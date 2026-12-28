---
title: "Hệ thống của bạn lớn cỡ nào (users, RPS, dữ liệu) và bạn đo bằng gì?"
level: mid
access: pro
order: 270
subtopic: project-stories
tier: extended
tags: [scale, metrics, behavioral]
posts: [spring-boot-actuator-va-giam-sat-production, uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, p99-latency-vs-average, micrometer-metrics-cardinality-alerting]
quiz:
  question: "Pet project không có user thật, bị hỏi hệ thống lớn cỡ nào. Trả lời thế nào?"
  options:
    - "Ước lượng hàng triệu user cho có vẻ lớn"
    - "Nói không có số nào nên không trả lời được"
    - "Nói thật là chưa có user, đưa số đo từ test tải và nguồn đo"
    - "Lấy số liệu của công ty lớn cùng ngành"
  answer: 2
  why: "Người phỏng vấn chấm sự trung thực và việc bạn biết đo. Số bịa sẽ lộ khi bị hỏi nguồn; số từ test tải kèm cách đo thì bảo vệ được."
  wrong:
    - "Số bịa sẽ lộ ngay khi bị hỏi đo bằng gì, và kéo theo độ tin của các câu trả lời khác."
    - "Chưa có user thật vẫn đo được: test tải cho ra RPS và độ trễ. Không trả lời cho thấy bạn chưa từng đo."
    - "Đó là số của hệ thống khác, không nói gì về hệ thống của bạn và bạn không bảo vệ được khi bị hỏi."
---

## Trả lời ngắn

Đưa ba con số kèm nguồn: người dùng hoạt động, RPS cao điểm, dung lượng dữ liệu. Chưa có user thì nói thật và đưa số từ test tải.

| Đo gì | Lấy từ đâu |
| --- | --- |
| Người dùng hoạt động | Analytics, bảng đăng nhập |
| RPS cao điểm, p99 | Prometheus, log gateway |
| Dữ liệu | Kích thước DB, số dòng bảng lớn |

**3 ý phải nói:**

1. RPS cao điểm, kèm p99.
2. Nguồn của từng số.
3. Nút thắt đã thấy khi đo.

## 1. RPS cao điểm khác xa RPS trung bình ngày

Một triệu request mỗi ngày chia đều cho 86.400 giây ra khoảng 12 RPS. Nếu 20% số đó dồn vào một giờ trưa thì giờ ấy chịu khoảng 56 RPS. Hãy nói con số thứ hai, kèm p99 của giờ đó.

Với user, nói số đang hoạt động, vì tài khoản đăng ký rồi bỏ không tạo ra tải.

## 2. Dung lượng dữ liệu và tốc độ tăng

Nói số dòng, kích thước và mức tăng mỗi tháng của bảng lớn nhất. PostgreSQL cho kích thước, gồm cả index:

```sql
SELECT pg_size_pretty(pg_total_relation_size('orders'));
```

## 3. Trả lời khi pet project chưa có user

Chỉ nói những gì bạn đã tự chạy, ví dụ:

"MiniWallet là pet project nên chưa có user thật. Test nghiệm thu chạy 40 lệnh chuyển đồng thời không lệch số dư, và 20 request cùng Idempotency-Key chỉ chuyển một lần. Em chạy k6 trên laptop, xem RPS và p99 trong Prometheus từ metric Micrometer. Nút thắt em thấy là khoá dòng ví nóng."

Nói thêm là laptop không đại diện cho server thật.

## Câu hỏi nối tiếp

- **Tải tăng 10 lần thì cái gì quá tải trước?** Nói nút thắt bạn đã đo, ví dụ pool kết nối DB.
- **Một năm nữa có bao nhiêu dữ liệu?** Số dòng mỗi ngày × kích thước dòng × 365, ví dụ 50.000 × 200 byte × 365 = 3,65 GB.
- **Bẫy:** Nói pet project có "hàng triệu user". Bị hỏi "đo bằng gì?" mà không trả lời được thì các câu trước cũng mất tin.
