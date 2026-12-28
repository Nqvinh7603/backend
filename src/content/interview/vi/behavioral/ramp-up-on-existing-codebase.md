---
title: "Kể về lần bạn vào một dự án đang chạy: bạn làm quen codebase thế nào?"
level: junior
access: free
order: 120
subtopic: new-work
tags: [onboarding, codebase, behavioral]
posts: [mentoring-cho-senior-engineer, uoc-luong-va-chia-viec]
related: [onboarding-new-developer, code-review-purpose-pr-preparation, estimating-feature-work]
quiz:
  question: "Vào một dự án đang chạy, bạn kể cách làm quen codebase. Thứ tự nào hợp lý nhất?"
  options:
    - "Đọc toàn bộ code từ đầu tới cuối trước khi sửa gì"
    - "Nhận ngay một tính năng lớn để học nhanh nhất"
    - "Bức tranh lớn, chạy local, lần theo một request, sửa bug nhỏ"
    - "Đọc hết wiki và tài liệu cũ rồi mới chạy app"
  answer: 2
  why: "Thứ tự có chủ đích: bức tranh lớn, chạy local, lần theo một request, rồi một bug nhỏ có test đi hết review, CI, deploy. \"Em đọc code\" từ đầu tới cuối là câu trả lời yếu, không có thứ tự hay kết quả."
  wrong:
    - "Codebase lớn không ai đọc hết nổi, và đọc mà không chạy thì không nhớ. Câu trả lời cũng không có kết quả nào."
    - "Tính năng lớn khi chưa hiểu hệ thống dễ làm hỏng chỗ khác và kẹt lâu. Bug nhỏ cho vòng phản hồi nhanh hơn."
    - "Tài liệu cũ thường lỗi thời so với code. Chạy app và lần theo một request cho thấy hệ thống thật."
---

## Trả lời ngắn

Kể theo thứ tự đã làm và kết quả: xem sơ đồ, chạy local, lần theo một request, sửa một bug nhỏ, ghi lại cho người sau.

```mermaid
flowchart TD
  B["Bức tranh lớn: tài liệu, sơ đồ"] --> L["Chạy được ở local"]
  L --> R["Lần theo một request"]
  R --> F["Bug nhỏ có test"]
  F --> P["Đi hết review, CI, deploy"]
  P --> W["Ghi lại cho người sau"]
```

**3 ý phải nói:**

1. Không đọc hết code.
2. Lần theo một request thật.
3. Bug nhỏ đi hết quy trình.

## 1. Xem sơ đồ hệ thống, chạy app local

Clone repo, làm đúng README mà app vẫn tắt vì thiếu một biến môi trường không ai ghi. Chép lại lỗi và cách vượt qua cho người vào sau.

Trước đó xin sơ đồ hệ thống: có service nào, DB nào, ai phụ trách phần gì.

## 2. Lần theo một request bằng debugger

Đặt breakpoint ở controller nhận lệnh "đặt hàng", rồi bước qua service xuống tới DB, vừa đi vừa nhìn log.

Chỗ nào không rõ code phải trả về gì thì đọc test. Chỗ nào viết lạ thì `git blame` để tìm lý do. Tự thử 30 phút vẫn kẹt thì hỏi, kèm những gì đã thử.

## 3. Sửa bug nhỏ tới khi lên production

Chọn bug nhỏ, viết test, rồi đi đủ review, CI và deploy. Qua đó bạn biết ai duyệt PR, CI kiểm gì và code lên production thế nào.

## 4. Câu trả lời mẫu về làm quen codebase

Thay bằng việc và số của bạn:

> "Vào dự án thanh toán, tuần đầu em chạy local và lần theo luồng tạo đơn bằng debugger. Ngày thứ 4 em sửa một bug làm tròn tiền kèm test, ngày thứ 6 PR lên production. Em viết lại hướng dẫn setup, người vào sau giảm từ 2 ngày xuống nửa ngày."

## Câu hỏi nối tiếp

- **Không có tài liệu nào?** Tự vẽ sơ đồ trong lúc lần theo request, rồi nhờ người cũ xem lại.
- **Thấy code xấu ngay tuần đầu?** Ghi lại đã. Chưa hiểu vì sao nó như vậy mà refactor lớn thì dễ làm hỏng.
- **Bẫy:** Kể rằng mình đọc code từ đầu tới cuối. Người nghe không biết bạn đã làm được gì.
