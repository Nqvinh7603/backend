---
title: "Postmortem blameless là gì? Thế nào là một action item tốt?"
level: mid
access: pro
order: 410
subtopic: incidents
tags: [postmortem, incident, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [incident-response-first-15-minutes, estimating-feature-work]
quiz:
  question: "Sự cố xảy ra vì một dev chạy nhầm lệnh xoá dữ liệu trên production. Action item nào tốt nhất theo page?"
  options:
    - "Nhắc dev đó cẩn thận hơn khi thao tác production"
    - "Chặn lệnh xoá trực tiếp, thêm bước xác nhận; owner A, hạn 15/12"
    - "Tổ chức thêm một buổi đào tạo lệnh SQL cho cả team"
    - "Ghi tên người gây lỗi vào postmortem để rút kinh nghiệm"
  answer: 1
  why: "Action item tốt cụ thể, có owner, có hạn, kiểm chứng được, và làm lỗi không thể xảy ra. \"Cẩn thận hơn\" hay đào tạo thêm không đổi hệ thống, người sau vẫn mắc đúng lỗi đó."
---

## Trả lời ngắn

**Blameless** (không đổ lỗi) nghĩa là postmortem hỏi "**hệ thống đã cho phép lỗi xảy ra thế nào**", không hỏi ai làm sai. Action item tốt thì **cụ thể, có owner, có hạn, kiểm chứng được**, và ưu tiên **làm lỗi không thể xảy ra** hơn "cẩn thận hơn".

```mermaid
flowchart TD
  I["Sự cố đã khắc phục"] --> A["Ảnh hưởng: user, thời gian, tiền"]
  A --> T["Timeline theo phút"]
  T --> R["Nguyên nhân, yếu tố góp phần"]
  R --> X["Action item: owner, hạn"]
  X --> V["Kiểm chứng đã xong"]
```

**3 ý phải nói:**

1. Bị trách thì người ta **giấu thông tin**, và **người khác sẽ mắc đúng lỗi đó**: tìm lỗ hổng hệ thống, không tìm người.
2. Postmortem gồm **ảnh hưởng, timeline, nguyên nhân và yếu tố góp phần, action items**.
3. Action item **cụ thể, có owner, có hạn, kiểm chứng được**; ưu tiên **loại bỏ lỗi, phát hiện sớm** hơn "đào tạo thêm".

## 1. Vì sao phải blameless?

- Bị trách thì người ta **giấu thông tin**, timeline thiếu đúng chỗ quan trọng nhất.
- Lỗi do hệ thống cho phép: lần sau **một người khác** sẽ mắc đúng lỗi đó.
- Hỏi "vì sao hệ thống cho một lệnh xoá chạy trên production mà không cần xác nhận?", không hỏi "vì sao A chạy lệnh đó?".

## 2. Một postmortem gồm những gì?

- **Tóm tắt và ảnh hưởng**: bao nhiêu user, bao lâu, mất bao nhiêu tiền hoặc SLO.
- **Timeline theo phút**: phát hiện, phản ứng, khắc phục.
- **Nguyên nhân gốc và yếu tố góp phần**: thường nhiều hơn một.
- **Điều gì đi tốt, điều gì nhờ may mắn**.
- **Action items**.

## 3. Action item tốt trông thế nào?

| Kém | Tốt |
|---|---|
| "Cẩn thận hơn khi deploy" | "Canary 5%, tự rollback khi 5xx > 1%, owner: B, hạn 15/12" |
| "Cải thiện monitoring" | "Alert khi Hikari pending > 0 trong 2 phút, kèm link runbook" |
| "Review kỹ migration" | "CI chặn migration khoá bảng lớn (squawk/pg-lint)" |

## 4. Ưu tiên action item theo thứ tự nào?

1. **Loại bỏ** khả năng gây lỗi.
2. **Phát hiện sớm** hơn.
3. **Giảm phạm vi** ảnh hưởng.
4. **Khôi phục nhanh** hơn.
5. Tài liệu, đào tạo (yếu nhất).

Theo dõi tỉ lệ action item hoàn thành: postmortem mà action item không ai làm là lãng phí.

## 5. Câu trả lời mẫu

> "Mình từng viết postmortem cho lần chính mình làm hỏng production. Action item chính không phải 'mình sẽ cẩn thận', mà là thêm bước CI chặn đúng loại lỗi đó, có owner và hạn rõ ràng."

## Câu hỏi nối tiếp

- **Blameless có nghĩa là không ai chịu trách nhiệm?** Không. Trách nhiệm là sửa hệ thống; hành vi cố ý vẫn có hậu quả.
- **On-call bị đánh thức quá nhiều thì làm gì?** Kiểm kê alert và giữ lại alert dẫn tới hành động thật (xem mục gập).
- **Bẫy:** "Chỉ có một root cause." Sự cố thật thường là chuỗi nhiều yếu tố cùng lúc.

::::deep[Giảm alert cho on-call bị đánh thức quá nhiều]
- Kiểm kê alert trong 2–4 tuần: alert nào dẫn tới hành động thật?
- Xoá hoặc hạ cấp alert không cần làm gì ngay.
- Alert theo **triệu chứng người dùng thấy** (SLO, error budget burn rate) thay vì nguyên nhân (CPU 80%).
- Mỗi alert phải có runbook.
- Sửa tận gốc các nguồn alert lặp lại, đặt mục tiêu ví dụ dưới 2 page ngoài giờ mỗi tuần.
::::
