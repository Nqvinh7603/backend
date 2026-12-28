---
title: "Verification và validation khác nhau thế nào? QA, QC và testing có phải một?"
level: junior
access: pro
order: 110
subtopic: manual-basics
tags: [verification, validation, qa, qc, manual-testing]
posts: [lo-trinh-automation-test-java]
related: [black-white-grey-box-testing, test-plan-vs-test-strategy]
quiz:
  question: "Tester đọc tài liệu đặc tả và chỉ ra hai yêu cầu mâu thuẫn nhau, trước khi có dòng code nào. Đó là hoạt động gì?"
  options:
    - "Validation, vì kiểm sản phẩm có đúng nhu cầu"
    - "Verification, vì kiểm tài liệu đúng và nhất quán"
    - "Regression testing"
    - "Exploratory testing"
  answer: 1
  why: "Verification hỏi 'làm đúng cách chưa' và gồm cả review tài liệu, code mà không chạy phần mềm. Validation hỏi 'làm đúng thứ chưa', thường bằng chạy sản phẩm với người dùng hoặc tiêu chí nghiệm thu."
  wrong:
    - "Validation cần có sản phẩm để chạy và so với nhu cầu thật. Ở đây chưa có code, chỉ mới review tài liệu."
    - "Regression là chạy lại test sau khi đổi code để xem cái cũ có hỏng không. Ở đây chưa có code nào."
    - "Exploratory là vừa dùng phần mềm vừa thiết kế test. Chưa có phần mềm thì chưa khám phá được."
---

## Trả lời ngắn

Verification hỏi đã làm đúng đặc tả chưa. Validation hỏi sản phẩm có đúng thứ người dùng cần không.

| | Verification | Validation |
|---|---|---|
| Câu hỏi | đúng đặc tả? | đúng nhu cầu? |
| Cách | review, test theo đặc tả | UAT, người dùng chạy thử |
| Khi | sớm, từ lúc có tài liệu | khi có bản chạy được |

**3 ý phải nói:**

1. Verification làm được khi chưa có code.
2. Validation đối chiếu với người dùng.
3. Tìm lỗi càng sớm càng rẻ.

## 1. Verification: kiểm tài liệu và code theo đặc tả

Trang 3 viết khách được trả hàng trong 7 ngày, trang 12 lại viết 14 ngày. Tester đọc thấy và hỏi lại khi chưa có dòng code nào. Việc đó là verification: kiểm tài liệu có đúng và nhất quán không. Về sau, chạy test để so code với đặc tả cũng là verification.

## 2. Validation: kiểm sản phẩm với nhu cầu người dùng

Giả sử PO chốt 7 ngày kể từ lúc đặt, dev làm đúng, test xanh hết. Tới buổi nghiệm thu, khách ở tỉnh nói hàng đi mất 6 ngày, nhận xong chỉ còn một ngày để trả. Code khớp đặc tả, còn đặc tả thì sai nhu cầu. Validation bắt loại lỗi này, nên cần người dùng thật.

## 3. QA, QC và testing khác nhau thế nào

QA lo quy trình để ít sinh lỗi, chẳng hạn từ nay đặc tả nào cũng có hai người đọc chéo. QC kiểm chính sản phẩm để tìm lỗi. Testing là một phần của QC: chạy ca trả hàng ở ngày thứ 8 và so kết quả với kỳ vọng.

## Câu hỏi nối tiếp

- **UAT là gì?** Người dùng hoặc khách nghiệm thu trên môi trường gần thật, là một dạng validation.
- **Vì sao tester nên đọc đặc tả sớm?** Sửa một câu trong tài liệu rẻ hơn nhiều so với sửa code đã release.
- **Bẫy:** Trả lời rằng tester chờ có build mới vào việc là tự bỏ phần review yêu cầu, chỗ bắt lỗi rẻ nhất.
