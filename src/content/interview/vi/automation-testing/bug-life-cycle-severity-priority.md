---
title: "Vòng đời của bug gồm những trạng thái nào? Severity và priority khác nhau ra sao?"
level: junior
access: free
order: 140
subtopic: manual-basics
tags: [bug-life-cycle, severity, priority, manual-testing]
posts: [lo-trinh-automation-test-java]
related: [writing-good-bug-report, smoke-sanity-regression-testing]
quiz:
  question: "Logo công ty trên trang chủ bị sai màu ngay trước buổi ra mắt với khách. Severity và priority nào hợp lý?"
  options:
    - "Severity cao, priority cao"
    - "Severity cao, priority thấp"
    - "Severity thấp, priority cao"
    - "Severity thấp, priority thấp"
  answer: 2
  why: "Severity đo mức hỏng của hệ thống: logo sai màu không làm hỏng chức năng nào nên thấp. Priority đo mức cần sửa gấp theo kinh doanh: sắp gặp khách nên cao."
  wrong:
    - "Sửa gấp là đúng, nhưng logo sai màu không làm hỏng chức năng nào nên severity không cao."
    - "Ngược cả hai: không chức năng nào hỏng nên severity thấp, còn sắp gặp khách nên phải sửa gấp."
    - "Severity thấp là đúng, nhưng buổi ra mắt với khách sắp diễn ra nên priority phải cao."
---

## Trả lời ngắn

Bug đi từ New, Assigned, Fixed, Retest tới Closed, còn lỗi thì Reopened. Severity là mức hỏng về kỹ thuật, tester đánh giá. Priority là mức cần sửa gấp, PO quyết.

```mermaid
flowchart LR
  N["New"] --> A["Assigned"] --> F["Fixed"] --> R["Retest"]
  R -->|"đạt"| C["Closed"]
  R -->|"còn lỗi"| O["Reopened"] --> A
  N -->|"không phải bug, trùng"| X["Rejected"]
```

**3 ý phải nói:**

1. Tester đóng bug sau khi test lại, không phải dev.
2. Severity: hỏng nặng cỡ nào.
3. Priority: sửa trước hay sau.

## 1. Trạng thái bug từ New tới Closed

Tester bấm Thanh toán, nhận lỗi 500 và tạo bug ở trạng thái New. Trưởng nhóm giao cho một dev, bug thành Assigned. Dev sửa, đưa bản mới lên môi trường test và chuyển sang Fixed.

Tester làm lại đúng các bước cũ (Retest), chạy được thì Closed, vẫn lỗi thì Reopened và bug quay về dev. Dev không tự đóng bug, vì chạy được trên máy mình chưa chắc chạy được trên môi trường test.

## 2. Ví dụ severity và priority khác nhau

Logo sai màu không làm hỏng chức năng nào, severity thấp. Nhưng chiều nay ra mắt với khách, nên priority cao.

Ngược lại, một màn báo cáo cả năm mới có người mở mà bấm vào là crash: severity cao, priority có thể thấp. Thanh toán lỗi thì cao cả hai. Lỗi chính tả ở trang trợ giúp thì thấp cả hai.

## 3. Trạng thái Deferred, Duplicate và Cannot reproduce

Bug để lại bản sau thì chuyển Deferred, nhớ ghi lý do. Trùng bug đã có thì Duplicate, kèm link sang bug kia. Dev không làm lại được thì Cannot reproduce, tester bổ sung bước, dữ liệu, log.

## Câu hỏi nối tiếp

- **Dev nói "not a bug" thì làm gì?** Mở đặc tả ra đối chiếu. Không rõ thì hỏi PO rồi ghi câu trả lời vào bug.
- **Một bug bị mở lại nhiều lần nói lên điều gì?** Thường là sửa vội, thiếu test tái hiện lỗi, hoặc báo cáo chưa rõ bước.
- **Bẫy:** Xếp việc sửa theo severity thì cả đội sửa màn báo cáo hiếm ai mở, còn khách tới vẫn thấy logo sai.
