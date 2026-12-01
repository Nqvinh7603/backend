---
title: "Code review nhằm mục đích gì, và bạn chuẩn bị một PR thế nào trước khi gửi review?"
level: junior
access: free
order: 310
subtopic: code-review
tags: [code-review, pull-request]
posts: [code-review-hieu-qua]
related: [code-review-what-to-look-for, code-review-bottleneck-automation]
quiz:
  question: "Bạn có một tính năng mới kèm refactor đổi tên khắp module, tổng 1.500 dòng. Trước khi gửi review nên làm gì?"
  options:
    - "Gửi một PR duy nhất để reviewer thấy đủ bối cảnh"
    - "Gửi luôn, reviewer sẽ tự chia nhỏ lúc đọc"
    - "Gộp thêm vài fix nhỏ khác để đỡ mở nhiều PR"
    - "Tự review, tách refactor khỏi thay đổi hành vi thành các PR nhỏ"
  answer: 3
  why: "Một PR một mục đích, khoảng 100–400 dòng, refactor tách khỏi thay đổi hành vi thì reviewer mới đọc kỹ được. PR 1.500 dòng trộn lẫn thường chỉ được duyệt qua loa."
---

## Trả lời ngắn

Code review không chỉ để bắt bug: nó **giữ codebase nhất quán**, **chia sẻ kiến thức** và là nơi team **thống nhất chuẩn**. Trước khi gửi PR, mình **tự review diff**, giữ PR **nhỏ, một mục đích**, viết mô tả "vì sao, test thế nào, rủi ro gì", và để CI xanh.

```mermaid
flowchart TD
  D["Tự đọc diff như reviewer"] --> O["Một PR một mục đích"]
  O --> S["Khoảng 100–400 dòng"]
  S --> W["Mô tả: vì sao, test, rủi ro"]
  W --> C["CI xanh rồi mới nhờ"]
```

**3 ý phải nói:**

1. Review để **giữ chất lượng**, **chia sẻ kiến thức** (giảm bus factor) và **thống nhất chuẩn**.
2. Tự review trước, **một PR một mục đích**, **100–400 dòng**; refactor tách khỏi thay đổi hành vi.
3. Mô tả **vì sao, test thế nào, rủi ro gì**; **gắn nhãn comment** để tác giả biết cái nào chặn merge.

## 1. Code review để làm gì?

- **Chất lượng và nhất quán**: codebase dễ đọc, dễ bảo trì.
- **Chia sẻ kiến thức**: giảm "bus factor" (rủi ro khi một người nghỉ là không ai hiểu module).
- **Thống nhất chuẩn**: tranh luận một lần trong review, ghi lại thành quy ước.
- **Học hai chiều**: junior review code senior cũng có giá trị.

## 2. Checklist trước khi gửi PR

- Tự đọc diff trên giao diện review như reviewer; xoá log debug, code chết.
- **Một PR một mục đích**; refactor tách riêng khỏi thay đổi hành vi.
- **Khoảng 100–400 dòng**. PR lớn thì chia lát dọc hoặc merge từng phần sau feature flag.
- Mô tả: bối cảnh (ticket), vì sao chọn cách này, đã test thế nào, chỗ cần chú ý, rủi ro deploy (migration, config).
- Test và CI xanh trước khi nhờ người.

## 3. Gắn nhãn comment thế nào?

- **TODO / phải sửa**: đúng đắn, bảo mật, vi phạm chuẩn; chặn merge.
- **NIT**: chi tiết nhỏ, không chặn.
- **OPTIONAL**: gợi ý, tác giả tự quyết.
- **FYI**: thông tin, không cần làm gì.

## 4. Mô tả PR mẫu

> "PR này thêm retry cho lời gọi thanh toán. Mình chọn retry ở client thay vì ở consumer vì… Đã test bằng WireMock với 3 kịch bản timeout. Nhờ anh xem kỹ phần idempotency key ở `PaymentClient`."

## Câu hỏi nối tiếp

- **PR bao nhiêu dòng là vừa?** Nói con số kèm lý do (tải nhận thức của reviewer), không chỉ "càng nhỏ càng tốt".
- **PR lớn không chia được?** Chia theo lát dọc, hoặc merge dần sau feature flag.
- **Pull request là gì?** Đề xuất đưa một nhánh vào nhánh khác, kèm nơi để review, bình luận và chạy CI. Branch protection trên `main` (bắt buộc review, CI xanh, cấm force push) biến PR thành **cửa duy nhất** để code vào.
- **Bẫy:** "Review là để người giỏi hơn duyệt code." Mục tiêu chính là chia sẻ hiểu biết và giữ codebase dễ bảo trì.

::::deep[Vì sao con số vài trăm dòng]
Các nghiên cứu về code review cho thấy khả năng phát hiện lỗi giảm rõ khi PR vượt vài trăm dòng, hoặc khi một lượt review kéo dài quá 60 phút liền. Reviewer bắt đầu lướt thay vì đọc. Vì vậy chia nhỏ PR giúp chất lượng review chứ không chỉ giúp tốc độ.
::::
