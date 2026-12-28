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

Chọn vấn đề có hậu quả thật như mất tiền, sập, chậm. Kể theo STAR, có phương án đã loại và kết quả kiểm chứng được.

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

## 1. Chọn vấn đề có hậu quả rõ ràng

Cổng thanh toán gửi lại IPN, MiniWallet xử lý lần nữa và ví nhận gấp đôi. Ai nghe cũng hiểu vì sao phải sửa. Còn "lần đầu em dùng Kafka" chỉ khó với bạn.

Lấy chuyện bạn là người dẫn cách giải, kể gọn trong 2 phút.

## 2. Câu trả lời mẫu theo STAR

Mẫu, thay bằng việc bạn làm thật:

> "Cổng thanh toán gửi IPN nhiều lần, có lần tới lúc ví đang lỗi. Test cho thấy một lệnh nạp bị cộng tiền hai lần. Em cần mỗi lệnh nạp cộng đúng một lần.
>
> Em cân nhắc khoá Redis theo mã giao dịch, nhưng khoá có thể hết hạn giữa chừng. Em chọn bảng ghi IPN đã xử lý với unique constraint; cộng tiền và ghi outbox nằm cùng transaction, rồi Kafka phát event từ outbox.
>
> Sau đó test IPN trùng, tới muộn và ví lỗi đều qua, từ cộng hai lần còn một. Bài học: chặn trùng ngay trong DB giữ số dư."

## 3. Dùng số liệu từ test khi chưa có production

Dự án cá nhân thì lấy số từ test, như số lần cộng tiền trước và sau, rồi kể test dựng tình huống thế nào. Đừng bịa phần trăm, hỏi cách đo là lộ.

## Câu hỏi nối tiếp

- **Vì sao không dùng Redis lock?** Lock hết hạn giữa chừng vẫn trùng; unique constraint nằm cùng transaction với số dư.
- **Nếu Kafka giao event hai lần?** Consumer cũng idempotent, lưu id event đã xử lý.
- **Bẫy:** Kể chuyện học Docker vất vả ra sao. Người nghe chưa thấy bạn giải được vấn đề nào của hệ thống.
