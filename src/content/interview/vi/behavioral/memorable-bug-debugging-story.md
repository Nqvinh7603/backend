---
title: "Kể về một bug bạn nhớ nhất từng debug. Bạn tiếp cận nó thế nào?"
level: mid
access: pro
order: 260
subtopic: project-stories
tags: [debugging, behavioral, star]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, transaction-gay-hai-va-cach-tim]
related: [incident-response-first-15-minutes, blameless-postmortem-action-items, ramp-up-on-existing-codebase]
quiz:
  question: "Được hỏi kể về bug bạn nhớ nhất, câu chuyện nào ghi điểm nhất?"
  options:
    - "Bug ly kỳ nhất, kể chi tiết từng dòng code đã thử"
    - "Bug do người khác gây ra, nhấn mạnh mình sửa rất nhanh"
    - "Bug khó tái hiện, kể theo STAR có số liệu và cách chặn tái diễn"
    - "Bug đơn giản sửa trong 5 phút để cho thấy mình nhanh"
  answer: 2
  why: "Người phỏng vấn chấm cách suy luận: thu hẹp bằng dữ kiện, tìm nguyên nhân gốc, rồi chặn tái diễn, kèm số liệu. Độ ly kỳ hay tốc độ sửa không cho thấy điều đó."
  wrong:
    - "Kể từng dòng code làm người nghe lạc trong chi tiết, không thấy được bạn thu hẹp nguyên nhân thế nào."
    - "Nhấn mạnh lỗi của người khác nghe như đổ lỗi, và sửa nhanh không cho thấy cách bạn suy luận."
    - "Bug sửa trong 5 phút không có gì để điều tra, nên không cho thấy bạn debug bài khó thế nào."
---

## Trả lời ngắn

Chọn bug khó tái hiện, kể theo STAR: ảnh hưởng có số, cách thu hẹp, nguyên nhân gốc, cách sửa. Họ chấm cách bạn suy luận.

```mermaid
flowchart TD
  S["Ổn định hệ thống"] --> D["Thu thập dữ kiện"]
  D --> R["Tái hiện"]
  R --> N["Thu hẹp bằng thí nghiệm"]
  N --> F["Sửa gốc + test tái hiện"]
  F --> G["Alert, guard chặn tái diễn"]
```

**3 ý phải nói:**

1. STAR, có số liệu.
2. Thu hẹp bằng thí nghiệm.
3. Kết bằng cách chặn tái diễn.

## 1. Câu mẫu: đơn bị trừ tiền hai lần

Câu mẫu, đi theo STAR (bối cảnh, nhiệm vụ, hành động, kết quả):

> Khoảng 0,5% đơn bị trừ tiền hai lần, chỉ vào giờ cao điểm. Mình phụ trách luồng thanh toán nên phải chặn mất tiền trước: tắt retry tự động. Log cho thấy đơn lỗi nào cũng có hai request cùng `orderId`, cái sau tới ngay khi cái trước hết timeout. Mình viết test với cổng thanh toán giả trả lời chậm hơn timeout, và lỗi hiện ra: client tưởng hỏng nên gửi lại, còn server thiếu idempotency key nên trừ tiền lần nữa. Thêm key và unique constraint thì lỗi về 0.

## 2. Thu hẹp nguyên nhân bằng log và test

Người phỏng vấn nghe kỹ nhất đoạn giữa. Lỗi chỉ có lúc đông gợi ý chuyện chậm. Log thu hẹp tiếp còn những request gửi lại. Test với cổng giả thì xác nhận, vì bật chậm là lỗi, tắt chậm là hết.

Nếu đoạn này của bạn chỉ có "mình thử nhiều cách rồi tự nhiên hết", nên chọn bug khác.

## 3. Chặn tái diễn bằng test và alert

Bật lại retry, giờ đã an toàn vì có key. Giữ test tái hiện trong bộ test để ai lỡ bỏ key thì CI đỏ. Đặt alert khi một `orderId` có hai giao dịch trừ tiền.

## Câu hỏi nối tiếp

- **Nếu làm lại, bạn làm gì khác?** Nêu thật: ví dụ đáng lẽ có metric giao dịch trùng từ đầu.
- **Bug do người khác gây ra?** Kể không đổ lỗi, tập trung vào hệ thống.
- **Bẫy:** Đọc lại từng dòng code đã thử thì hết năm phút người nghe vẫn chưa biết nguyên nhân gốc là gì.
