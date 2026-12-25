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
  question: "Sự cố xảy ra vì một dev chạy nhầm lệnh xoá dữ liệu trên production. Action item nào tốt nhất theo page?"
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

**Blameless** (không đổ lỗi): postmortem hỏi "**hệ thống đã cho phép lỗi xảy ra thế nào**", không hỏi ai sai. Action item tốt **có owner, có hạn** và làm lỗi **không thể lặp lại**.

```mermaid
flowchart TD
  I["Sự cố đã khắc phục"] --> A["Ảnh hưởng: user, thời gian, tiền"]
  A --> T["Timeline theo phút"]
  T --> R["Nguyên nhân, yếu tố góp phần"]
  R --> X["Action item: owner, hạn"]
  X --> V["Kiểm chứng đã xong"]
```

**3 ý phải nói:**

1. Hỏi hệ thống, không hỏi ai.
2. Việc cần làm có owner, hạn.
3. Sửa hệ thống, không nhắc nhở.

## 1. Vì sao không đổ lỗi?

Giống điều tra tai nạn máy bay: người ta tìm vì sao quy trình để phi công nhầm, không chỉ phạt phi công. Đổ lỗi thì lần sau mọi người giấu sai sót, và người khác vẫn mắc đúng lỗi đó.

## 2. Postmortem gồm gì?

1. **Ảnh hưởng**: bao nhiêu user, bao lâu, mất bao nhiêu tiền.
2. **Timeline theo phút**: phát hiện lúc nào, ai làm gì.
3. **Nguyên nhân và yếu tố góp phần**: hỏi "vì sao" nhiều lần, dừng ở chỗ sửa được bằng hệ thống.
4. **Action item** và lịch kiểm tra đã xong chưa.

## 3. Action item tốt trông thế nào?

Sự cố: một dev chạy nhầm lệnh xoá dữ liệu trên production.

| Kém | Tốt |
|---|---|
| "Nhắc dev cẩn thận hơn" | "Chặn lệnh xoá trực tiếp trên production, thêm bước xác nhận; owner A, hạn 15/12" |
| "Đào tạo thêm SQL" | "Tài khoản truy cập production mặc định chỉ đọc; owner B, hạn 20/12" |

Ít mà làm xong tốt hơn nhiều mà bỏ dở.

## Câu hỏi nối tiếp

- **Ai viết postmortem?** Người xử lý chính viết nháp, cả nhóm review.
- **Làm sao chắc action item được làm?** Tạo ticket thật, theo dõi trong họp tuần đến khi đóng.
- **Bẫy:** ghi tên người gây lỗi làm "nguyên nhân gốc". Đó là triệu chứng; nguyên nhân là hệ thống cho phép lỗi đó.
