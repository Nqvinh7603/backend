---
title: "Test plan và test strategy khác nhau thế nào? Một test plan cho release cần có gì?"
level: senior
access: pro
order: 630
subtopic: strategy
tags: [test-plan, test-strategy, risk-based-testing]
related: [when-to-automate-vs-manual-testing, verification-vs-validation-testing, maintainable-automation-framework-design]
quiz:
  question: "Release có 2 tuần test nhưng phạm vi đủ cho 4 tuần. Test plan nên xử lý thế nào?"
  options:
    - "Test đều mọi tính năng, mỗi cái một chút"
    - "Bỏ regression, chỉ test tính năng mới"
    - "Xin lùi release mà không nêu rủi ro cụ thể"
    - "Xếp ưu tiên theo rủi ro, ghi rõ phần không test và để PO chấp nhận rủi ro"
  answer: 3
  why: "Risk-based testing: test sâu chỗ hỏng thì đắt (thanh toán, dữ liệu), ghi rõ phần không phủ. Quyết định chấp nhận rủi ro là của PO hoặc người phụ trách sản phẩm, có thông tin minh bạch từ tester."
  wrong:
    - "Chia đều thì chỗ rủi ro cao như thanh toán chỉ được test nông ngang với chỗ ít quan trọng."
    - "Tính năng mới hay làm hỏng tính năng cũ. Bỏ hết regression là bỏ đúng lưới bắt loại lỗi đó."
    - "Không có rủi ro cụ thể thì người quyết định không có cơ sở để lùi, và đề nghị dễ bị gạt đi."
---

## Trả lời ngắn

Test strategy là cách test chung của dự án, ít đổi. Test plan là kế hoạch cho một release: test gì, ai làm, khi nào, rủi ro ở đâu.

| | Test strategy | Test plan |
|---|---|---|
| Phạm vi | dự án, tổ chức | một release, tính năng |
| Đổi | hiếm | mỗi release |
| Trả lời | test thế nào | test gì, khi nào, ai |

**3 ý phải nói:**

1. Strategy dùng lâu dài, plan theo từng release.
2. Plan xếp ưu tiên theo rủi ro.
3. Ghi rõ phần không test.

## 1. Hai tuần test cho phạm vi bốn tuần

Ngày release đã chốt, đội test có hai tuần, danh sách tính năng thì đủ việc cho bốn. Strategy đã định sẵn dự án test ở những cấp nào, tự động phần nào, chạy trên môi trường nào, nên không phải bàn lại. Plan lo phần riêng của đợt này là chọn cái gì test trước.

Chấm mỗi tính năng bằng khả năng hỏng × thiệt hại khi hỏng. Thanh toán, phân quyền và dữ liệu khách được test sâu, trang giới thiệu chỉ cần smoke. Phần nào không kịp thì viết thẳng vào plan để PO quyết định có chấp nhận rủi ro không.

## 2. Những dòng cần có trong plan

Với một sprint, plan dài một trang là vừa:

- Phạm vi: test gì và không test gì.
- Rủi ro chính, kèm cách giảm.
- Môi trường, dữ liệu, người, lịch.
- Điều kiện để bắt đầu và để dừng test (entry, exit criteria).

Dòng "không test gì" hay bị bỏ quên nhất. Thiếu nó, lúc bug lọt ra cả đội cãi nhau xem phần đó đã test chưa.

## Câu hỏi nối tiếp

- **Exit criteria ví dụ?** Không còn bug nghiêm trọng mở, regression chính đạt, rủi ro còn lại được PO ký nhận.
- **Đội agile có cần test plan?** Cần, nhưng ngắn: một trang cho sprint hoặc release.
- **Bẫy:** Khoe test plan 40 trang dễ bị hỏi ngược là ai đọc. Không ai đọc thì phần chưa test tới lúc hỏng mới lộ ra.
