---
title: "Một bug report tốt cần những gì? Làm sao để dev tái hiện được ngay?"
level: mid
access: pro
order: 150
subtopic: manual-basics
tags: [bug-report, manual-testing, jira]
related: [bug-life-cycle-severity-priority, sql-for-testers-verify-data]
quiz:
  question: "Bug report nào giúp dev tái hiện nhanh nhất?"
  options:
    - "Trang thanh toán bị lỗi, sửa gấp"
    - "Bước tái hiện, dữ liệu dùng, kết quả mong đợi và thực tế, môi trường, ảnh và log"
    - "Ảnh chụp màn hình lỗi, không cần mô tả"
    - "Video 10 phút quay toàn bộ buổi test"
  answer: 1
  why: "Dev cần đi lại đúng đường của tester: bước, dữ liệu, môi trường, và biết khác biệt giữa mong đợi và thực tế. Ảnh và log là bằng chứng. Thiếu các thứ đó là bug bị trả lại 'cannot reproduce'."
  wrong:
    - "Không có bước, dữ liệu hay môi trường, dev phải hỏi lại hoặc đoán. Chữ gấp không giúp tái hiện."
    - "Ảnh chỉ cho thấy kết quả cuối, không cho biết đã làm gì, với dữ liệu nào để ra lỗi đó."
    - "Dev phải xem cả 10 phút để tìm vài giây có lỗi, và vẫn không biết dữ liệu hay môi trường."
---

## Trả lời ngắn

Bug report tốt là bản người khác làm theo ra đúng lỗi đó mà không cần hỏi lại.

| Phần | Ví dụ |
|---|---|
| Tiêu đề | Áp mã GIAM10 hai lần trừ 20% tổng đơn |
| Môi trường | staging, build 2.14.0, Chrome 131 |
| Bước | 1. Thêm áo M ... 3. Bấm Áp dụng hai lần |
| Mong đợi / Thực tế | giảm 10% / giảm 20% |
| Bằng chứng | ảnh, request ID, đơn ORD-981 |

**3 ý phải nói:**

1. Một bug một report.
2. Tiêu đề nói triệu chứng và điều kiện.
3. Kèm request ID để dev tìm log.

## 1. Viết tiêu đề và bước tái hiện rõ ràng

Dev mở ticket "Lỗi giỏ hàng", thêm một món vào giỏ, áp mã một lần, thấy tổng tiền đúng và đóng lại. Lỗi vẫn còn, vì ticket không nói phải bấm Áp dụng hai lần.

Viết lại tiêu đề thành "Áp mã GIAM10 hai lần thì giảm 20% (đơn trên 500k)" là dev biết cần đơn cỡ nào và phải bấm gì. Thân ticket ghi đủ các phần như bảng trên. Riêng request ID giúp dev tìm ra dòng log của đúng lần bấm đó, khỏi dò theo giờ.

## 2. Kiểm tra lại bug trước khi gửi report

- Làm lại từ đầu ít nhất một lần và ghi tần suất, ví dụ 3/5 lần.
- Tìm xem đã có ai báo bug này chưa.
- Thu hẹp điều kiện: thử trình duyệt khác, tài khoản khác, đơn dưới 500k.

Bước thu hẹp tốn thời gian nhất, nhưng biết được "chỉ bị trên Safari" thì dev đỡ phải đoán. Thử một lúc chưa ra thì cứ gửi, ghi rõ đã thử những gì.

## Câu hỏi nối tiếp

- **Bug chỉ thỉnh thoảng xảy ra?** Ghi tần suất, thời điểm, request ID để dev đối chiếu log.
- **Có nên ghi nguyên nhân đoán?** Được, tách riêng dòng "ghi chú", không trộn vào kết quả thực tế.
- **Bẫy:** Gom ba lỗi vào một ticket cho gọn. Dev sửa được hai, ticket không đóng được, và lỗi thứ ba dễ bị quên.
