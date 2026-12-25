---
title: "PM muốn ra MVP sớm hơn một tháng, business coi kiến trúc là chi phí thừa: bạn phản hồi thế nào?"
level: senior
access: pro_only
order: 540
subtopic: estimation
tier: extended
tags: [architecture, trade-off, communication]
posts: [kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [functional-vs-non-functional-requirements, avoid-overengineering-ddd-clean, architecture-rules-enforcement]
quiz:
  question: "PM muốn ra MVP sớm hơn một tháng và coi kiến trúc là chi phí thừa. Câu trả lời nào page khuyên?"
  options:
    - "Đưa các phương án đổi phạm vi hoặc nguồn lực kèm rủi ro, để PM chọn"
    - "Đồng ý, rồi âm thầm cắt bớt test để kịp ngày"
    - "Từ chối, vì kiến trúc chưa sẵn sàng cho MVP"
    - "Đồng ý, cả team làm thêm giờ để giữ nguyên phạm vi"
  answer: 0
  why: "Ra sớm là phải đổi một thứ khác, và PM quyết khi thấy rõ hệ quả. Âm thầm cắt test giấu rủi ro khỏi người ra quyết định; từ chối thẳng thì không đưa lựa chọn nào."
  wrong:
    - "Người phỏng vấn nghe ra bạn giấu rủi ro: PM tưởng chất lượng vẫn nguyên trong khi test đã bị cắt."
    - "Nghe như bạn đặt kiến trúc lên trên mục tiêu kinh doanh và không đưa cho PM lựa chọn nào."
    - "Làm thêm giờ cả tháng không bền và dễ sinh lỗi. Nó cũng cho thấy bạn né việc đàm phán phạm vi."
---

## Trả lời ngắn

Ra sớm hơn **được, nhưng phải đổi một thứ khác**: phạm vi, chất lượng tạm thời hoặc nguồn lực. Đưa **phương án có hệ quả rõ** để PM chọn.

```mermaid
flowchart TD
  Y["PM muốn ra sớm 1 tháng"] --> S["Cắt phạm vi từ dưới lên"]
  S --> Q["Giảm chất lượng có kiểm soát"]
  Q --> N["Giữ: bảo mật, tiền, dữ liệu"]
  N --> D["Ghi nợ kỹ thuật, có hạn"]
  D --> P["PM chọn phương án"]
```

**3 ý phải nói:**

1. Ra sớm phải đổi thứ khác.
2. Có thứ không được cắt.
3. PM chọn khi thấy rõ hệ quả.

## 1. Mở đầu thế nào?

Giống sửa nhà trước Tết: muốn xong sớm thì bớt hạng mục, làm tạm vài chỗ, hoặc thuê thêm thợ.

Đừng nói "không được", cũng đừng âm thầm cắt test. Hỏi trước: **vì sao cần sớm** (hội chợ, khách lớn, đối thủ)? Lý do đó quyết định cắt gì.

## 2. Đưa phương án ra sao?

- **A. Cắt phạm vi**: bỏ báo cáo và màn hình admin, làm tay tạm thời; kịp ngày.
- **B. Giảm chất lượng có kiểm soát**: chạy một server, chưa tự scale; ghi thành nợ kỹ thuật có hạn trả.
- **C. Thêm người**: chỉ giúp nếu việc chia được và có người quen codebase.

**Không cắt**: bảo mật, tính đúng của tiền, khả năng sao lưu dữ liệu.

## 3. Nói về kiến trúc thế nào?

Không nói "clean architecture", nói **hệ quả**: "bỏ phần này thì tính năng thanh toán thứ hai sẽ mất 3 tuần thay vì 3 ngày". Ghi quyết định lại, kèm ngày xem lại.

## Câu hỏi nối tiếp

- **PM chọn phương án bạn thấy rủi ro?** Nói rõ rủi ro bằng văn bản, rồi làm hết sức theo quyết định đó.
- **Nợ kỹ thuật không bao giờ được trả?** Gắn nó vào roadmap với ngày cụ thể, không để trong backlog vô hạn.
- **Bẫy:** đồng ý giữ nguyên phạm vi rồi bắt cả team làm thêm giờ hoặc âm thầm bỏ test.
