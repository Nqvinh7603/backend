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

Functional requirement mô tả hệ thống *làm gì* (đặt hàng, hoàn tiền); non-functional requirement (quality attribute) mô tả nó *làm tốt đến mức nào* (p99 < 300 ms, 99,9% availability, chịu 2.000 RPS). Architectural driver là những yếu tố định hình kiến trúc, thường chia bốn nhóm: functional requirement quan trọng, quality attribute, constraint (ngân sách, công nghệ bắt buộc, luật), và mục tiêu kinh doanh (time-to-market). Kiến trúc chủ yếu bị quyết định bởi quality attribute và constraint, không phải tính năng.

## Giải thích sâu

### Quality attribute phải đo được
"Hệ thống phải nhanh" là vô dụng. Viết thành kịch bản: *nguồn kích thích → điều kiện → phản hồi → thước đo*. Ví dụ: "Khi 2.000 người dùng đồng thời mở trang sản phẩm vào giờ cao điểm, p99 latency < 300 ms và lỗi < 0,1%".

### 99,9% availability được down bao lâu
| SLA | Mỗi năm | Mỗi tháng (30 ngày) | Mỗi ngày |
|---|---|---|---|
| 99% | 3,65 ngày | 7,2 giờ | 14,4 phút |
| 99,9% | 8,76 giờ | 43,2 phút | 1,44 phút |
| 99,99% | 52,6 phút | 4,3 phút | 8,6 giây |

Mỗi số 9 thêm vào thường tăng chi phí đáng kể: multi-AZ, deploy không downtime, on-call. Nhớ rằng availability của chuỗi phụ thuộc nối tiếp là tích: ba service 99,9% gọi nối tiếp chỉ còn khoảng 99,7%.

### Trade-off giữa các quality attribute
Consistency vs availability (CAP khi có partition), latency vs durability (`acks=all`), bảo mật vs tiện dụng, chi phí vs độ dư thừa. Kiến trúc là chọn ưu tiên giữa chúng — vì vậy phải biết driver nào quan trọng nhất trước khi chọn công nghệ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trong phỏng vấn system design, hỏi NFR trước khi vẽ: lượng user, đọc/ghi, latency, nhất quán, ngân sách.
- Phân biệt SLI (thứ đo), SLO (mục tiêu nội bộ), SLA (cam kết hợp đồng có phạt).
- Senior: nêu error budget — còn ngân sách lỗi thì được deploy nhanh, hết thì ưu tiên ổn định.
- **Hiểu lầm thường gặp:** "Non-functional là phần phụ làm sau". Nó quyết định kiến trúc; thêm sau thường là viết lại.
