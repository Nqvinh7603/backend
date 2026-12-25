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

Đưa **ba con số**: người dùng, **RPS cao điểm**, **dung lượng dữ liệu**, kèm **nguồn đo**. Hệ thống nhỏ thì **nói thật** rồi đưa số từ **test tải**.

| Đo gì | Lấy từ đâu |
| --- | --- |
| Người dùng hoạt động | Analytics, bảng đăng nhập |
| RPS cao điểm, p99 | Prometheus, log gateway |
| Dữ liệu | Kích thước DB, số dòng bảng lớn |

**3 ý phải nói:**

1. Số cao điểm, không chỉ trung bình.
2. Nói được nguồn của từng số.
3. Nhỏ thì nói thật, kèm số test tải.

## 1. Số nào, đo ở đâu

- **RPS cao điểm** quan trọng hơn trung bình ngày; nói kèm **p99 latency**.
- **Dữ liệu**: bảng lớn nhất bao nhiêu dòng, tăng bao nhiêu mỗi tháng.
- Mỗi số gắn một nguồn: "Grafana tuần trước", "`pg_total_relation_size`".

## 2. Câu trả lời mẫu với MiniWallet

"MiniWallet là pet project nên chưa có user thật. Em đo ở hai chỗ. Một là test nghiệm thu: 40 lệnh chuyển đồng thời không lệch số dư, 20 request cùng Idempotency-Key chỉ chuyển một lần. Hai là metric Micrometer trên `/actuator/prometheus`: em chạy k6 trên laptop rồi đọc RPS và p99 ở đó. Nút thắt em thấy là khoá dòng ví nóng."

## 3. Lỗi hay gặp

- Bịa số lớn rồi không nói được nguồn.
- Nói RPS trung bình ngày, bỏ qua cao điểm.
- Nhầm số user đăng ký với số user hoạt động.

## Câu hỏi nối tiếp

- **Tải tăng 10 lần thì cái gì vỡ trước?** Nói nút thắt bạn đã đo, ví dụ pool kết nối DB hoặc khoá dòng nóng.
- **Dữ liệu một năm nữa bao nhiêu?** Ước lượng nhanh: số dòng mỗi ngày × kích thước dòng × 365.
- **Bẫy:** đưa số "hàng triệu user" cho một pet project; hỏi nguồn là lộ.
