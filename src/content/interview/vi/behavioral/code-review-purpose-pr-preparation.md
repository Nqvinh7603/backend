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

Code review không chỉ bắt bug: nó **giữ code nhất quán** và **chia sẻ kiến thức**. Trước khi gửi, **tự review diff**, giữ PR **nhỏ, một mục đích**, viết mô tả rõ và để CI xanh.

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

## 1. Code review để làm gì?

Giống nhờ bạn đọc lại bài luận trước khi nộp: bắt lỗi chính tả, nhưng quan trọng hơn là bạn hiểu bài.
- Bắt lỗi logic, bảo mật, ca biên.
- Giữ code theo cùng chuẩn của team.
- Ít nhất hai người hiểu mỗi phần code.

## 2. Chuẩn bị PR thế nào?

1. **Tự đọc diff** trên giao diện review như người lạ: xoá log debug, code thừa.
2. **Một PR một mục đích**, khoảng 100–400 dòng. Refactor đổi tên khắp module tách thành PR riêng, trước PR thay đổi hành vi.
3. **Mô tả**: vì sao làm, test thế nào, rủi ro, ảnh chụp nếu có UI.
4. **CI xanh** rồi mới gắn reviewer.

## 3. Ví dụ: tính năng 1.500 dòng kèm refactor?

Tách thành: PR 1 đổi tên (không đổi hành vi, duyệt nhanh); PR 2 thêm lớp mới kèm test; PR 3 nối vào luồng chính sau feature flag. PR 1.500 dòng trộn lẫn thường chỉ được duyệt qua loa.

## Câu hỏi nối tiếp

- **Nhận comment không đồng ý thì sao?** Trả lời bằng lý do và dữ liệu; không chắc thì hỏi thêm người thứ ba.
- **PR nhỏ mà tính năng lớn?** Dùng feature flag để merge từng phần mà chưa bật cho user.
- **Bẫy:** gửi một PR khổng lồ "để reviewer thấy đủ bối cảnh". Bối cảnh nằm ở mô tả, không ở kích thước.
