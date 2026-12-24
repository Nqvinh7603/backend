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

Bug report tốt để **người khác tái hiện được mà không cần hỏi lại**: tiêu đề rõ, **bước tái hiện**, **dữ liệu**, **mong đợi và thực tế**, môi trường, bằng chứng.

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

## 1. Tiêu đề tốt và xấu

Như gọi cấp cứu: nói rõ ở đâu, chuyện gì, ai bị, đừng chỉ hét "có chuyện".

- Xấu: "Lỗi giỏ hàng".
- Tốt: "Áp mã giảm giá hai lần thì giảm gấp đôi (đơn trên 500k)".

## 2. Thói quen trước khi gửi

- Tái hiện lại ít nhất một lần, ghi tần suất (3/5 lần).
- Tìm bug trùng trước khi tạo mới.
- Thu hẹp điều kiện: chỉ Safari? chỉ tài khoản mới?

## Câu hỏi nối tiếp

- **Bug chỉ thỉnh thoảng xảy ra?** Ghi tần suất, thời điểm, request ID để dev đối chiếu log.
- **Có nên ghi nguyên nhân đoán?** Được, tách riêng dòng "ghi chú", không trộn vào kết quả thực tế.
- **Bẫy:** gom nhiều lỗi vào một report. Một phần được sửa thì không đóng được, trạng thái rối.
