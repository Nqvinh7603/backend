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

**Verification**: làm **đúng cách** chưa (đúng đặc tả), gồm review tài liệu, code. **Validation**: làm **đúng thứ** người dùng cần chưa, kiểm bằng chạy sản phẩm thật.

| | Verification | Validation |
|---|---|---|
| Câu hỏi | đúng đặc tả? | đúng nhu cầu? |
| Cách | review, walkthrough | chạy test, UAT |
| Khi | sớm, trước khi chạy | khi có bản chạy được |

**3 ý phải nói:**

1. Verification không cần chạy phần mềm.
2. Validation đối chiếu với người dùng.
3. Tìm lỗi càng sớm càng rẻ.

## 1. Ví dụ

Đặt may áo: kiểm đúng số đo trên phiếu là verification; khách mặc vừa và thích là validation. Áo đúng số đo mà khách không mặc được vẫn hỏng.

## 2. QA, QC, testing

- **QA**: cải thiện **quy trình** để ít lỗi (review, checklist, định nghĩa xong).
- **QC**: kiểm **sản phẩm** để tìm lỗi.
- **Testing**: một phần của QC, chạy sản phẩm để so kết quả với kỳ vọng.

## Câu hỏi nối tiếp

- **UAT là gì?** Người dùng hoặc khách nghiệm thu trên môi trường gần thật: dạng validation.
- **Vì sao tester nên đọc đặc tả sớm?** Sửa một câu trong tài liệu rẻ hơn nhiều so với sửa code đã release.
- **Bẫy:** "Tester chỉ làm việc khi có bản build." Review yêu cầu sớm là nơi tester bắt lỗi rẻ nhất.
