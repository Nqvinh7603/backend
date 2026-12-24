---
title: "Khi nào nên tự động hoá test, khi nào giữ manual? Tính lợi ích của automation thế nào?"
level: senior
access: pro
order: 640
subtopic: strategy
tags: [test-automation, manual-testing, roi, test-strategy]
posts: [lo-trinh-automation-test-java]
related: [rest-assured-api-vs-ui-tests, smoke-sanity-regression-testing, exploratory-testing-sessions]
quiz:
  question: "Ca test nào nên tự động hoá trước?"
  options:
    - "Luồng đặt hàng chạy lại mỗi bản build, giao diện đã ổn định"
    - "Màn hình mới đang đổi thiết kế mỗi tuần"
    - "Kiểm tra cảm nhận màu sắc và bố cục có đẹp không"
    - "Kịch bản chỉ chạy một lần khi chuyển dữ liệu"
  answer: 0
  why: "Tự động hoá có lợi khi ca chạy lặp nhiều lần, ổn định và kết quả rõ ràng đúng sai. Giao diện đang đổi làm test vỡ liên tục; cảm nhận thẩm mỹ cần con người; việc làm một lần thì viết script tốn hơn làm tay."
  wrong:
    - "Thiết kế đổi mỗi tuần thì test vỡ mỗi tuần, công bảo trì nhiều hơn công tiết kiệm được."
    - "Đẹp hay không là đánh giá chủ quan, không có kết quả đúng sai rõ ràng để máy kiểm."
    - "Chỉ chạy một lần thì không có lần lặp nào để thu lại công viết script."
---

## Trả lời ngắn

Tự động hoá ca **lặp nhiều lần, ổn định, đúng sai rõ ràng**. Giữ **manual** cho thứ cần con người: khám phá, trải nghiệm, tính năng đang đổi.

| Tự động | Manual |
|---|---|
| Regression, smoke | Exploratory |
| Nhiều bộ dữ liệu | Trải nghiệm, thẩm mỹ |
| Kiểm qua API | Tính năng đang đổi |
| Chạy mỗi build | Việc chỉ làm một lần |

**3 ý phải nói:**

1. Tự động thứ lặp lại và ổn định.
2. Chi phí gồm cả bảo trì, không chỉ viết.
3. Manual vẫn cần cho khám phá.

## 1. Tính lợi ích

Như mua máy rửa bát: đáng nếu rửa mỗi ngày, phí nếu cả tháng nấu một lần.

Lợi ích ≈ (thời gian làm tay × số lần chạy) − (thời gian viết + bảo trì). Ca regression 20 phút chạy mỗi ngày: sau vài tuần đã hoàn vốn. Ca vỡ mỗi lần đổi UI: có thể không bao giờ hoàn vốn.

## 2. Thứ tự nên làm

- Smoke tự động chạy mỗi lần deploy.
- Logic nghiệp vụ qua API.
- Vài luồng UI quan trọng nhất.
- Phần còn lại: manual theo rủi ro, chuyển dần khi ổn định.

## Câu hỏi nối tiếp

- **Mục tiêu "tự động 100%"?** Không thực tế; đo bằng thời gian phản hồi và bug lọt, không bằng phần trăm.
- **Ai bảo trì test tự động?** Cả đội; test đỏ chặn merge thì người đổi code sửa.
- **Bẫy:** tự động hoá cả quy trình manual tệ. Tự động một quy trình rối chỉ ra kết quả rối nhanh hơn.
