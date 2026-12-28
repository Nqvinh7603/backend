---
title: "Postmortem blameless là gì? Thế nào là một action item tốt?"
level: mid
access: pro
order: 410
subtopic: incidents
tier: extended
tags: [postmortem, incident, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [incident-response-first-15-minutes, estimating-feature-work]
quiz:
  question: "Sự cố xảy ra vì một dev chạy nhầm lệnh xoá dữ liệu trên production. Action item nào tốt nhất?"
  options:
    - "Nhắc dev đó cẩn thận hơn khi thao tác production"
    - "Chặn lệnh xoá trực tiếp, thêm bước xác nhận; owner A, hạn 15/12"
    - "Tổ chức thêm một buổi đào tạo lệnh SQL cho cả team"
    - "Ghi tên người gây lỗi vào postmortem để rút kinh nghiệm"
  answer: 1
  why: "Action item tốt cụ thể, có owner, có hạn, kiểm chứng được, và làm lỗi không thể xảy ra. \"Cẩn thận hơn\" hay đào tạo thêm không đổi hệ thống, người sau vẫn mắc đúng lỗi đó."
  wrong:
    - "Lời nhắc không đổi hệ thống: người khác, hoặc chính dev đó lúc mệt, vẫn gõ nhầm được lệnh ấy."
    - "Dev đó biết SQL, họ chạy nhầm chứ không phải không biết. Đào tạo thêm không chặn được lần nhầm sau."
    - "Nêu tên là đổ lỗi, trái với blameless. Lần sau người ta sẽ giấu lỗi thay vì báo sớm."
---

## Trả lời ngắn

Postmortem blameless hỏi hệ thống đã để lỗi xảy ra thế nào, không truy ai sai. Action item tốt có owner, có hạn, kiểm chứng được và chặn lỗi lặp lại.

```mermaid
flowchart TD
  I["Sự cố đã khắc phục"] --> A["Ảnh hưởng: user, thời gian, tiền"]
  A --> T["Timeline theo phút"]
  T --> R["Nguyên nhân, yếu tố góp phần"]
  R --> X["Action item: owner, hạn"]
  X --> V["Kiểm chứng đã xong"]
```

**3 ý phải nói:**

1. Tìm lỗ hổng trong hệ thống.
2. Mỗi việc có owner và hạn.
3. Chặn bằng công cụ, đừng nhắc suông.

## 1. Lệnh DELETE chạy nhầm trên production

Một dev định dọn dữ liệu thử trên staging, nhưng cửa sổ terminal đang nối vào production. Nếu postmortem kết luận "dev bất cẩn" thì tuần sau tài khoản ấy vẫn xoá được dữ liệu thật, và người khác vẫn có thể nhầm cửa sổ.

Viết blameless thì hỏi vì sao tài khoản hằng ngày có quyền xoá mà không cần xác nhận. Không bị trách thì người trong cuộc mới dám kể đủ chi tiết.

## 2. Bốn phần của một postmortem

1. Ảnh hưởng: bao nhiêu user, bao lâu, thiệt hại bao nhiêu tiền.
2. Timeline theo phút: phát hiện lúc nào, ai làm gì.
3. Nguyên nhân và yếu tố góp phần: hỏi "vì sao" nhiều lần, tới chỗ sửa được bằng hệ thống.
4. Action item, kèm ngày kiểm tra đã xong chưa.

## 3. Action item phải thay đổi hệ thống

"Nhắc dev cẩn thận hơn" hay "đào tạo thêm SQL" không chặn được lần nhầm sau. Với sự cố trên, có thể ghi:

- Chặn lệnh xoá trực tiếp trên production, thêm bước xác nhận. Owner A, hạn 15/12.
- Tài khoản truy cập production mặc định chỉ đọc. Owner B, hạn 20/12.

Đến hạn, thử lệnh xoá bằng tài khoản thường, bị từ chối là đạt.

## Câu hỏi nối tiếp

- **Ai viết postmortem?** Người xử lý chính viết nháp, cả nhóm review.
- **Làm sao chắc action item được làm?** Tạo ticket thật và xem lại trong họp tuần tới khi đóng.
- **Bẫy:** Ghi tên người gõ lệnh vào mục nguyên nhân gốc. Lần sau người ta sẽ giấu lỗi, còn lỗ hổng phân quyền vẫn nguyên.
