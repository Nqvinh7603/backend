---
title: "Architectural driver là gì? Functional và non-functional requirement khác nhau thế nào?"
level: mid
access: pro
order: 360
tags: [architecture, requirements, nfr]
posts: [kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [architecture-tradeoffs-with-business, avoid-overengineering-ddd-clean]
---

## Trả lời ngắn

**Functional requirement** mô tả hệ thống **làm gì** (đặt hàng, hoàn tiền); **non-functional requirement** (NFR, quality attribute) mô tả nó **làm tốt tới mức nào** (p99 < 300 ms, 99,9% availability, chịu 2.000 RPS). **Architectural driver** là những yếu tố định hình kiến trúc, gồm bốn nhóm. Kiến trúc chủ yếu bị quyết định bởi **quality attribute và constraint**, không phải tính năng.

## 1. Bốn nhóm architectural driver là gì?

- **Functional requirement quan trọng**: luồng cốt lõi (thanh toán, đặt chỗ).
- **Quality attribute**: hiệu năng, availability, bảo mật, khả năng mở rộng.
- **Constraint** (ràng buộc): ngân sách, công nghệ bắt buộc, luật.
- **Mục tiêu kinh doanh**: time-to-market, chi phí vận hành.

## 2. Viết quality attribute thế nào cho đo được?

"Hệ thống phải nhanh" là vô dụng. Viết thành kịch bản: **nguồn kích thích → điều kiện → phản hồi → thước đo**.

> Khi 2.000 người dùng đồng thời mở trang sản phẩm vào giờ cao điểm, p99 latency < 300 ms và lỗi < 0,1%.

## 3. 99,9% availability được down bao lâu?

| SLA | Mỗi năm | Mỗi tháng (30 ngày) | Mỗi ngày |
|---|---|---|---|
| 99% | 3,65 ngày | 7,2 giờ | 14,4 phút |
| 99,9% | 8,76 giờ | 43,2 phút | 1,44 phút |
| 99,99% | 52,6 phút | 4,3 phút | 8,6 giây |

- **Mỗi số 9** thêm vào thường tăng chi phí đáng kể: multi-AZ, deploy không downtime, on-call.
- **Chuỗi nối tiếp là tích**: ba service 99,9% gọi nối tiếp chỉ còn khoảng 99,7%.

## 4. Quality attribute đánh đổi với nhau ra sao?

- **Consistency vs availability** (CAP khi có partition).
- **Latency vs durability** (`acks=all`).
- **Bảo mật vs tiện dụng**.
- **Chi phí vs độ dư thừa**.

Kiến trúc là chọn ưu tiên giữa chúng, nên phải biết driver nào quan trọng nhất **trước khi chọn công nghệ**.

## Tóm tắt

- Functional = làm gì; NFR = làm tốt tới đâu.
- Driver: tính năng chính, quality attribute, constraint, mục tiêu kinh doanh.
- NFR phải viết thành kịch bản có số đo.
- Mỗi số 9 availability đắt hơn; chuỗi nối tiếp nhân xác suất.

## Câu hỏi nối tiếp

- **Phỏng vấn system design nên làm gì trước?** Hỏi NFR trước khi vẽ: lượng user, tỉ lệ đọc/ghi, latency, nhất quán, ngân sách.
- **SLI, SLO, SLA khác gì?** SLI là thứ đo, SLO là mục tiêu nội bộ, SLA là cam kết hợp đồng có phạt.
- **Error budget là gì?** Còn ngân sách lỗi thì được deploy nhanh; hết thì ưu tiên ổn định.
- **Bẫy:** "Non-functional là phần phụ làm sau." Nó quyết định kiến trúc; thêm sau thường là viết lại.
