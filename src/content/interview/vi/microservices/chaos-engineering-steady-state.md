---
title: "Chaos engineering là gì, và bắt đầu một thí nghiệm chaos an toàn thế nào?"
level: mid
access: free
order: 270
tags: [chaos-engineering, resilience, game-day]
posts: [timeout-retry-va-circuit-breaker, xu-ly-su-co-va-postmortem]
related: [circuit-breaker-bulkhead-cascading-failure, timeout-retry-backoff-jitter, availability-99-5-to-99-95]
---

## Trả lời ngắn

**Chaos engineering** là **chủ động gây lỗi có kiểm soát** (giết pod, thêm độ trễ, cắt mạng tới DB) để kiểm chứng hệ thống **thật sự** chịu được như ta tưởng, trước khi sự cố thật xảy ra lúc 3 giờ sáng. Mỗi thí nghiệm có bốn bước: **định nghĩa trạng thái ổn định**, đặt **giả thuyết**, **bơm lỗi với phạm vi nhỏ**, rồi **so kết quả**. Netflix nổi tiếng với Chaos Monkey giết instance ngẫu nhiên trên production.

## 1. Bốn bước của một thí nghiệm?

1. **Steady state** đo được: tỉ lệ thành công ≥ 99,5%, p99 ≤ 500 ms, số đơn/phút.
2. **Giả thuyết**: "Giết 1 trong 6 pod order, steady state vẫn giữ."
3. **Bơm lỗi** với **blast radius** (phạm vi ảnh hưởng) nhỏ: một pod, 1% traffic, một zone.
4. **So sánh**: giữ được thì tăng độ khó; vỡ thì tìm nguyên nhân, sửa, chạy lại.

Luôn có **nút dừng** (kill switch): steady state lệch quá ngưỡng là tự động huỷ thí nghiệm.

## 2. Bơm những loại lỗi nào?

| Lỗi | Kiểm chứng điều gì |
|---|---|
| Giết pod/instance | Tự thay pod, LB gỡ instance chết |
| Thêm 300 ms – 2 s độ trễ | Timeout, retry, circuit breaker có đúng không |
| Cắt mạng tới DB/Redis/Kafka | Fallback, hàng đợi đầy thì sao |
| CPU/bộ nhớ 100%, đĩa đầy | Autoscale, health check, log có làm sập app |
| Lệch đồng hồ | Token hết hạn sớm, scheduler chạy sai |

## 3. Vì sao không chỉ thử ở staging?

- Traffic, dữ liệu, số replica, cache hit rate ở staging **khác production**.
- Staging chứng minh hệ thống chịu được **trên staging**.
- Lộ trình hợp lý: game day thủ công ở staging → tự động ở staging → production phạm vi nhỏ ngoài giờ cao điểm → mở rộng dần.

## 4. Khi nào chưa nên làm?

- Chưa có **observability**: bơm lỗi mà không nhìn thấy gì.
- Chưa có quy trình **xử lý sự cố** và rollback.
- Hệ thống đang có lỗi đã biết hằng ngày: sửa lỗi đó trước.

## Tóm tắt

- Gây lỗi có kiểm soát để kiểm chứng resilience.
- Steady state → giả thuyết → bơm lỗi nhỏ → so sánh.
- Blast radius nhỏ và kill switch là bắt buộc.
- Cần observability và quy trình sự cố trước.

## Câu hỏi nối tiếp

- **Công cụ nào?** Chaos Mesh, LitmusChaos (Kubernetes), AWS Fault Injection Service, Gremlin; Toxiproxy để thêm độ trễ trong test tích hợp.
- **Kết quả đáng giá nhất thường là gì?** Dependency ngầm và timeout mặc định vô hạn mà không ai biết.
- **Bẫy:** "Chaos engineering là phá ngẫu nhiên trên production." Nó là thí nghiệm có giả thuyết, phạm vi và nút dừng; phá không kiểm soát chỉ là gây sự cố.

::::deep[Kịch bản một game day 2 giờ]
- **Trước**: chọn một giả thuyết, báo trước cho đội trực và các đội phụ thuộc, chuẩn bị dashboard steady state và lệnh dừng.
- **30 phút đầu**: chạy lỗi nhỏ nhất (một pod), mọi người quan sát cùng một dashboard, một người ghi chép mốc thời gian.
- **Giữa**: tăng dần (thêm độ trễ tới DB), ghi lại cái gì báo động, cái gì không, và mất bao lâu để người trực nhận ra.
- **Cuối**: viết lại như một postmortem blameless: điều đúng như giả thuyết, điều bất ngờ, action item có người nhận và hạn chót.
::::
