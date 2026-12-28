---
title: "Exploratory testing là gì? Làm sao để nó không thành test bừa?"
level: mid
access: pro
order: 230
subtopic: test-design
tags: [exploratory-testing, session-based-testing, manual-testing]
related: [decision-table-state-transition-testing, when-to-automate-vs-manual-testing]
quiz:
  question: "Điều gì giúp exploratory testing có cấu trúc, đo được?"
  options:
    - "Viết trước đầy đủ từng bước như test case"
    - "Chỉ làm khi đã hết test case"
    - "Charter rõ mục tiêu, khung thời gian cố định và ghi chép phát hiện"
    - "Để người mới làm vì không cần kinh nghiệm"
  answer: 2
  why: "Session-based testing: mỗi phiên có charter (khám phá gì, để tìm loại rủi ro nào), giới hạn 60–90 phút, ghi lại đã thử gì, thấy gì, còn câu hỏi gì. Vừa tự do vừa báo cáo được."
  wrong:
    - "Viết sẵn từng bước thì thành scripted testing, mất phần vừa học vừa thiết kế test của exploratory."
    - "Đó là chuyện xếp lịch, không tạo ra cấu trúc hay số đo. Exploratory chạy song song với test case vẫn được."
    - "Exploratory dựa nhiều vào kinh nghiệm và hiểu biết nghiệp vụ để đoán chỗ dễ hỏng, người mới khó làm tốt."
---

## Trả lời ngắn

Exploratory testing là vừa tìm hiểu sản phẩm, vừa nghĩ ra test và chạy luôn. Nó có cấu trúc nhờ charter, khung giờ cố định và ghi chép.

| Thành phần | Ví dụ |
|---|---|
| Charter | Khám phá mã giảm giá để tìm cách giảm quá mức |
| Thời gian | 60 phút |
| Ghi chép | đã thử gì, bug, câu hỏi |
| Tổng kết | báo PO, đề xuất ca tự động |

**3 ý phải nói:**

1. Có mục tiêu, không bấm ngẫu nhiên.
2. Bổ sung cho test case viết sẵn.
3. Ca tìm ra bug nên thành test regression.

## 1. Ví dụ exploratory với mã giảm giá

Giỏ hàng 200.000 đồng, mã giảm 50.000. Tester áp mã ở tab đầu, còn 150.000. Sang tab hai mở sẵn, áp lại mã, giỏ còn 100.000.

Test case viết sẵn không có ca này. Tester nghĩ ra vì vừa thấy giỏ hàng không tự cập nhật giữa hai tab: kết quả bước trước gợi ra bước sau.

## 2. Charter, ghi chép và báo cáo

Trước khi bấm, tester viết charter: "khám phá mã giảm giá để tìm cách giảm quá mức". Gặp lỗi canh lề thì ghi lại rồi đi tiếp.

Phiên thường dài 60–90 phút. Vừa làm vừa ghi đã thử gì, thấy bug nào, còn thắc mắc gì. Hết giờ thì báo PO. Bug hai tab sửa xong nên thành test regression.

## 3. Chọn tính năng và dữ liệu test

Ưu tiên tính năng mới có đặc tả mỏng và vùng vừa nhiều bug, nhất là trước release. Bí ý tưởng thì thử:

- Dữ liệu cực trị: chuỗi rất dài, emoji, số âm.
- Gián đoạn: mất mạng, bấm Back, hai tab cùng sửa.
- Vai trò khác: khách, user bị khoá, admin.

## Câu hỏi nối tiếp

- **Báo cáo kết quả bằng gì?** Số phiên, bug theo mức độ, vùng đã xem và chưa xem.
- **Người mới làm được không?** Được, nếu đi cặp với người hiểu nghiệp vụ.
- **Bẫy:** Không charter, không ghi chép thì hết giờ chẳng kể lại được đã test gì.
