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
  question: "Được hỏi kể về bug bạn nhớ nhất, câu chuyện nào ghi điểm nhất theo page?"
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

Người phỏng vấn chấm **cách suy luận**, không chấm độ ly kỳ. Chọn bug **khó tái hiện**, kể theo **STAR**: ảnh hưởng có số, **thu hẹp** bằng dữ kiện, **nguyên nhân gốc**, sửa và **chặn tái diễn**.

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

## 1. STAR là gì?

Giống kể một ca bệnh: triệu chứng, xét nghiệm gì, chẩn đoán ra sao, điều trị và phòng tái phát.
- **S**ituation (bối cảnh), **T**ask (nhiệm vụ của bạn), **A**ction (bạn làm gì), **R**esult (kết quả có số).

## 2. Câu chuyện mẫu?

- **S**: khoảng 0,5% đơn bị trừ tiền hai lần, chỉ vào giờ cao điểm.
- **T**: mình phụ trách luồng thanh toán, cần dừng mất tiền và tìm gốc.
- **A**: tắt retry tự động để ổn định trước. Log cho thấy hai request cùng `orderId` cách nhau 30 ms. Tái hiện bằng test gửi đồng thời: lỗi xuất hiện khi cổng thanh toán chậm quá timeout và client gửi lại. Gốc: thiếu idempotency key.
- **R**: thêm idempotency key + unique constraint; lỗi về 0; thêm test đồng thời và alert khi có giao dịch trùng.

## 3. Ghi điểm ở đâu?

- Mỗi bước dựa trên **dữ kiện**, không đoán mò.
- **Ổn định trước**, sửa sau.
- Sửa **gốc**, không chỉ triệu chứng, và có thứ **chặn lặp lại**.

## Câu hỏi nối tiếp

- **Nếu làm lại, bạn làm gì khác?** Nêu thật: ví dụ đáng lẽ có metric giao dịch trùng từ đầu.
- **Bug do người khác gây ra?** Kể không đổ lỗi, tập trung vào hệ thống.
- **Bẫy:** kể chi tiết từng dòng code đã thử mà không có số liệu, nguyên nhân gốc hay bài học.
