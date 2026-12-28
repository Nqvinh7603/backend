---
title: "Code review nhằm mục đích gì, và bạn chuẩn bị một PR thế nào trước khi gửi review?"
level: junior
access: pro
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
  wrong:
    - "Đủ bối cảnh nhưng 1.500 dòng thì không ai đọc kỹ, và dòng đổi tên che mất dòng đổi hành vi."
    - "Tách PR là việc của tác giả. Reviewer không biết dòng nào là đổi tên máy móc, dòng nào đổi hành vi."
    - "Gộp thêm thì PR càng lớn và càng nhiều mục đích, càng khó review và khó revert riêng từng phần."
---

## Trả lời ngắn

Review để bắt lỗi, giữ code nhất quán và để thêm người hiểu code. Trước khi gửi, tự đọc diff, giữ PR nhỏ, viết mô tả rõ.

```mermaid
flowchart TD
  D["Tự đọc diff như reviewer"] --> O["Một PR một mục đích"]
  O --> S["Khoảng 100–400 dòng"]
  S --> W["Mô tả: vì sao, test, rủi ro"]
  W --> C["CI xanh rồi mới nhờ"]
```

**3 ý phải nói:**

1. Review còn để chia sẻ kiến thức.
2. Một PR một mục đích.
3. Tự review trước khi nhờ.

## 1. Comment "số tiền bằng 0 thì sao?"

Diff có dòng `if (amount < 0)` và reviewer để lại đúng câu đó. Một ca biên được bắt trước khi merge. Reviewer phải hiểu đoạn chuyển tiền mới hỏi được, nên từ giờ team có hai người sửa được nó.

Ngoài logic, reviewer nhìn thêm bảo mật và chuẩn chung của team. Khoảng trắng, thứ tự import thì để công cụ lo.

## 2. Tự đọc diff trước khi gắn reviewer

Mở PR ở dạng draft rồi đọc trên giao diện review như đọc code người khác. Log debug quên xoá thường lộ ra ở đây. Rồi viết mô tả:

- Vì sao cần thay đổi này.
- Đã test thế nào.
- Rủi ro, và ảnh chụp nếu có UI.

Chờ CI xanh rồi hãy nhờ. CI đỏ thì code lại đổi, họ phải đọc lần nữa.

## 3. Tách 1.500 dòng thành ba PR

Tính năng mới đi kèm đổi tên khắp module thì dòng đổi tên che mất dòng đổi hành vi, và PR cỡ này thường chỉ được duyệt qua loa. Tách theo mục đích, cố giữ mỗi PR khoảng 100 tới 400 dòng:

1. Đổi tên, không đổi hành vi. Có thể dài nhưng đọc nhanh.
2. Thêm lớp mới kèm test.
3. Nối vào luồng chính sau feature flag.

## Câu hỏi nối tiếp

- **Nhận comment không đồng ý thì sao?** Trả lời bằng lý do và dữ liệu; không chắc thì hỏi thêm người thứ ba.
- **PR nhỏ mà tính năng lớn?** Dùng feature flag để merge từng phần mà chưa bật cho user.
- **Bẫy:** Gửi một PR khổng lồ cho reviewer "đủ bối cảnh" thì họ lướt rồi bấm duyệt. Bối cảnh viết trong mô tả.
