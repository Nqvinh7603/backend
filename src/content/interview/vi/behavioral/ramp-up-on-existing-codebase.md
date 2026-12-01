---
title: "Kể về lần bạn vào một dự án đang chạy: bạn làm quen codebase thế nào?"
level: junior
access: pro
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
---

## Trả lời ngắn

Người phỏng vấn muốn nghe **cách làm có thứ tự** và **kết quả cụ thể**, không phải "em đọc code": **bức tranh lớn** → **chạy local** → **lần theo một request** → **sửa bug nhỏ** đi hết quy trình → **ghi lại** cho người sau.

```mermaid
flowchart TD
  B["Bức tranh lớn: tài liệu, sơ đồ"] --> L["Chạy được ở local"]
  L --> R["Lần theo một request"]
  R --> F["Bug nhỏ có test"]
  F --> P["Đi hết review, CI, deploy"]
  P --> W["Ghi lại cho người sau"]
```

**3 ý phải nói:**

1. Thứ tự: **bức tranh lớn → chạy local → lần theo một request** (controller → service → repository).
2. Đóng góp đầu là **bug nhỏ có test tái hiện**, đi hết **review, CI, deploy** sớm.
3. Tự tìm 15–30 phút rồi **hỏi kèm cái đã thử**; kết bằng **mốc thời gian** tự nhận và giao được việc.

## 1. Tuần đầu làm gì?

- **Bức tranh lớn**: README, tài liệu thiết kế, ADR, sơ đồ service; hỏi "luồng nào mang tiền về cho công ty?".
- **Chạy local**: dựng được app, DB, dữ liệu mẫu; ghi lại mọi chỗ vấp.
- **Lần theo một API tiêu biểu**: controller → service → repository, xem cách đội viết transaction, xử lý lỗi, map DTO, log.
- **Đọc PR đã merge gần đây**: thấy chuẩn review và loại việc đội hay làm.

## 2. Làm sao có đóng góp đầu tiên mà không phá gì?

- Nhận **bug nhỏ hoặc việc "good first issue"** có test.
- Viết **test tái hiện** trước khi sửa.
- Đi hết **quy trình**: branch, PR, CI, review, deploy, xem metric sau deploy.
- Mục tiêu tuần đầu là **hiểu quy trình**, không phải số dòng code.

## 3. Hỏi thế nào cho hiệu quả?

- Tự tìm 15–30 phút trước; hỏi kèm **cái đã thử** và **giả thuyết** của mình.
- Gom câu hỏi không gấp vào một buổi với senior.
- Ghi câu trả lời vào tài liệu chung: người sau đỡ hỏi lại.

## 4. Câu trả lời mẫu

> "Khi vào dự án thanh toán đang chạy, ngày đầu mình đọc tài liệu thiết kế và vẽ lại sơ đồ 6 service để hỏi senior xem có đúng không. Ngày thứ hai mình dựng được môi trường local và sửa luôn README chỗ thiếu biến môi trường. Sau đó mình lần theo API tạo giao dịch từ controller xuống repository để hiểu cách đội dùng transaction và idempotency key. Cuối tuần mình nhận một bug làm tròn tiền, viết test tái hiện, sửa và deploy. Tuần thứ ba mình nhận được tính năng đầu tiên cỡ ba ngày."

## Câu hỏi nối tiếp

- **Không có tài liệu nào thì sao?** Đọc test, schema DB, file cấu hình, lịch sử commit của module; vẽ sơ đồ rồi nhờ người cũ xác nhận.
- **Codebase rất cũ, không có test?** Viết characterization test (test ghi lại hành vi hiện tại) quanh chỗ cần sửa trước khi đụng vào.
- **Bẫy:** "Em đọc hết code rồi mới làm." Không ai đọc hết được; người phỏng vấn muốn thấy bạn biết **đọc có mục tiêu** và tạo giá trị sớm.

::::deep[Kế hoạch 30 / 60 / 90 ngày nếu được hỏi tiếp]
- **30 ngày**: chạy được mọi service mình phụ trách, sửa vài bug, nắm luồng nghiệp vụ chính, biết dashboard và cách trực sự cố.
- **60 ngày**: tự làm tính năng cỡ vừa từ thiết kế tới deploy, review được PR của người khác trong module của mình.
- **90 ngày**: đề xuất một cải tiến có số liệu (thời gian build, một query chậm, một chỗ hay lỗi) và dẫn dắt nó tới khi xong.

Trả lời bằng kế hoạch như vậy cho thấy bạn tự đặt mục tiêu đo được, thay vì chờ được giao việc.
::::
