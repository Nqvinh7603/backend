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

**Exploratory testing**: vừa học sản phẩm, vừa thiết kế và chạy test **cùng lúc**. Có cấu trúc nhờ **charter**, **khung giờ** và **ghi chép**.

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

## 1. Khi nào hiệu quả?

Như thám tử: có giả thuyết, lần theo manh mối, ghi lại; không đi lang thang.

- Tính năng mới, đặc tả mỏng.
- Trước release, tìm thứ test case không nghĩ tới.
- Vùng vừa có nhiều bug.

## 2. Gợi ý thử

- Dữ liệu cực trị: chuỗi rất dài, emoji, số âm.
- Gián đoạn: mất mạng, bấm Back, hai tab cùng sửa.
- Vai trò khác: khách, user bị khoá, admin.

## Câu hỏi nối tiếp

- **Đo kết quả thế nào?** Số phiên, bug tìm được theo mức độ, vùng đã và chưa khám phá.
- **Ai làm tốt?** Người hiểu nghiệp vụ và người dùng; người mới làm theo cặp.
- **Bẫy:** "Exploratory là test không cần chuẩn bị." Charter và kiến thức sản phẩm là phần chuẩn bị.
