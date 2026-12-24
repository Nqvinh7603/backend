---
title: "Khó khăn kỹ thuật lớn nhất trong dự án là gì và bạn giải quyết thế nào?"
level: mid
access: pro
order: 250
subtopic: project-stories
tags: [star, behavioral, problem-solving]
posts: [idempotency-kafka-va-ipn-thanh-toan, giai-quyet-van-de-va-trade-off]
related: [memorable-bug-debugging-story, kafka-dual-write-outbox, idempotency-key-rest-api]
quiz:
  question: "Kể khó khăn kỹ thuật lớn nhất, phần Result nên có gì?"
  options:
    - "Một con số trước/sau và cách bạn kiểm chứng nó"
    - "Cảm nhận của team rằng hệ thống đã ổn hơn"
    - "Danh sách thư viện mới đã thêm vào dự án"
    - "Số giờ bạn làm thêm để kịp xong"
  answer: 0
  why: "Result có số cho thấy vấn đề được giải thật và bạn biết đo. Cảm nhận, thư viện hay giờ làm thêm không chứng minh vấn đề đã hết."
  wrong:
    - "Cảm nhận không kiểm chứng được. Người phỏng vấn sẽ hỏi ổn hơn bao nhiêu và bạn không có số để đáp."
    - "Thư viện là phương tiện, thuộc phần Action. Nó không cho biết vấn đề đã được giải hay chưa."
    - "Giờ làm thêm đo công sức, không đo kết quả. Nó còn gợi ý bạn ước lượng hoặc lên kế hoạch chưa tốt."
---

## Trả lời ngắn

Chọn vấn đề **có hậu quả thật** (mất tiền, sập, chậm), kể theo **STAR**. Action nêu **phương án đã cân nhắc**; Result có **số trước/sau** và cách kiểm chứng.

```mermaid
flowchart TD
  S["Situation: hậu quả có số"] --> T["Task: việc của bạn"]
  T --> A["Action: phương án, vì sao chọn"]
  A --> R["Result: số trước/sau, test chặn lại"]
```

**3 ý phải nói:**

1. Vấn đề có hậu quả, không chỉ "khó code".
2. Có phương án bị loại và lý do.
3. Kết quả có số, có test giữ.

## 1. Chọn câu chuyện nào

- Khó vì **đúng sai**, tải hay lỗi khi chạy đồng thời, không phải "lần đầu dùng Kafka".
- Bạn là người **dẫn** cách giải.
- Kể được trong 2 phút, kết bằng bài học.

## 2. Câu trả lời mẫu với MiniWallet

- **S**: cổng thanh toán gửi IPN nhiều lần, có lần tới sau khi ví đang lỗi; test cho thấy một lệnh nạp bị cộng tiền hai lần.
- **T**: em cần mỗi lệnh nạp cộng tiền đúng một lần.
- **A**: em cân nhắc khoá theo mã giao dịch, rồi chọn bảng ghi IPN đã xử lý với unique constraint, cộng tiền trong cùng transaction. Cộng tiền xong thì ghi outbox để Kafka phát event.
- **R**: test gửi IPN trùng, tới muộn, ví lỗi đều qua; cộng tiền đúng một lần.

## Câu hỏi nối tiếp

- **Vì sao không dùng Redis lock?** Lock hết hạn giữa chừng vẫn trùng; unique constraint nằm cùng transaction với số dư.
- **Nếu Kafka giao event hai lần?** Consumer cũng idempotent, lưu id event đã xử lý.
- **Bẫy:** kể việc khó với bản thân (học Docker) thay vì vấn đề có hậu quả cho hệ thống.
