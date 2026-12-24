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
  question: "Vào một dự án đang chạy, bạn kể cách làm quen codebase. Thứ tự nào page khuyên?"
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

Người phỏng vấn muốn nghe **thứ tự** và **kết quả cụ thể**, không phải "em đọc code": **bức tranh lớn**, **chạy local**, **lần theo một request**, **sửa bug nhỏ**, rồi **ghi lại** cho người sau.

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

## 1. Làm theo thứ tự nào?

Giống đến thành phố mới: xem bản đồ, đi thử một tuyến xe buýt, rồi mới tự đi ngõ nhỏ.
1. **Bức tranh lớn**: sơ đồ hệ thống, các service, DB, ai phụ trách gì.
2. **Chạy local**: vướng chỗ nào thì ghi lại.
3. **Lần theo một request**, ví dụ "đặt hàng": từ controller qua service tới DB, bằng debugger và log.
4. **Một bug nhỏ có test**, đi hết review, CI, deploy.

## 2. Câu chuyện mẫu?

"Vào dự án thanh toán đang chạy, tuần đầu mình chạy local và lần theo luồng tạo đơn bằng debugger. Ngày thứ 4 mình sửa một bug làm tròn tiền kèm test, PR lên production ngày thứ 6. Mình viết lại hướng dẫn setup, người vào sau giảm từ 2 ngày xuống nửa ngày."

## 3. Học nhanh nhờ đâu?

- Đọc **test** để hiểu hành vi mong đợi.
- `git log`, `git blame` xem vì sao code thành như vậy.
- Hỏi đúng người, sau khi đã thử 30 phút và ghi rõ đã thử gì.

## Câu hỏi nối tiếp

- **Không có tài liệu nào?** Tự vẽ sơ đồ khi lần theo request, nhờ người cũ xem lại.
- **Thấy code xấu ngay tuần đầu?** Ghi lại, chưa refactor lớn khi chưa hiểu vì sao nó như vậy.
- **Bẫy:** "em đọc toàn bộ code từ đầu tới cuối"; không có thứ tự và không có kết quả.
