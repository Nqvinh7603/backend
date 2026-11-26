---
title: "1 triệu request mỗi ngày là bao nhiêu QPS, và 99,99% availability được chết bao lâu?"
level: junior
access: free
order: 50
tags: [estimation, availability]
posts: [uoc-luong-back-of-the-envelope]
related: [littles-law-capacity-estimation, estimation-to-design-decisions, design-url-shortener]
---

## Trả lời ngắn

Một ngày có 86.400 ≈ 10⁵ giây, nên 1 triệu request/ngày ≈ 12 QPS trung bình; đỉnh thường gấp 2–10 lần, lấy ~50 QPS để thiết kế. 99,99% ("bốn số 9") cho phép khoảng 52 phút downtime mỗi năm, tức ~4,3 phút mỗi tháng.

## Giải thích sâu

Những con số nên thuộc:

| Availability | Downtime/năm | Downtime/tháng |
|---|---|---|
| 99% | 3,65 ngày | ~7,2 giờ |
| 99,9% | 8,76 giờ | ~43 phút |
| 99,95% | 4,4 giờ | ~22 phút |
| 99,99% | 52,6 phút | ~4,3 phút |
| 99,999% | 5,3 phút | ~26 giây |

Quy đổi nhanh: X triệu/ngày ≈ 12·X QPS. 100 triệu DAU × 10 request = 10⁹/ngày ≈ 12K QPS, đỉnh ~25–50K. Dung lượng: số bản ghi × kích thước × thời gian lưu × hệ số replication (thường 3).

Độ trễ cần thuộc theo bậc: đọc RAM ~100 ns, SSD random ~100 µs, round-trip trong cùng datacenter ~0,5 ms, liên lục địa ~150 ms. Một server ứng dụng thường chịu vài nghìn QPS đơn giản; một Postgres vài nghìn đến chục nghìn query/s tuỳ query; Redis ~100K ops/s mỗi node.

Availability nối tiếp nhân với nhau: ba thành phần 99,9% gọi tuần tự cho ~99,7%. Chạy song song dự phòng thì 1 − (1 − 0,999)² = 99,9999% về lý thuyết, nếu lỗi độc lập.

## Mẹo trả lời / Câu hỏi nối tiếp

- Làm tròn mạnh tay (10⁵ giây/ngày) và nói rõ là ước lượng bậc độ lớn.
- Luôn tách trung bình và đỉnh; thiết kế cho đỉnh.
- Nối tiếp: "Hệ thống phụ thuộc 5 service 99,9% thì availability tổng bao nhiêu?" — ~99,5%.
- **Hiểu lầm thường gặp:** ước lượng phải chính xác. Mục tiêu là biết cần 1 server hay 100, cần cache hay không, chứ không phải con số đến hàng đơn vị.
