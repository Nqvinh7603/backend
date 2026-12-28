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
  question: "PM muốn ra MVP sớm hơn một tháng và coi kiến trúc là chi phí thừa. Nên trả lời thế nào?"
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

Ra sớm được, nhưng phải đổi lấy một thứ khác: phạm vi, chất lượng tạm thời hoặc nguồn lực. Đưa vài phương án kèm hệ quả để PM chọn.

```mermaid
flowchart TD
  Y["PM muốn ra sớm 1 tháng"] --> S["Cắt phạm vi từ dưới lên"]
  S --> Q["Giảm chất lượng có kiểm soát"]
  Q --> N["Giữ: bảo mật, tiền, dữ liệu"]
  N --> D["Ghi nợ kỹ thuật, có hạn"]
  D --> P["PM chọn phương án"]
```

**3 ý phải nói:**

1. Hỏi lý do cần ra sớm.
2. Không cắt bảo mật, tiền, sao lưu.
3. Nói rõ hệ quả, PM quyết.

## 1. Hỏi lý do cần MVP sớm trước khi cắt phạm vi

PM nhắn: "Tháng sau có hội chợ, mình ra MVP sớm hơn một tháng được không?" Khách ở hội chợ chỉ xem luồng chính, nên màn hình admin làm sau được. Nếu lý do là một khách lớn đang đòi báo cáo thì báo cáo lại phải giữ.

## 2. Ba phương án ra MVP sớm

- Cắt phạm vi: bỏ báo cáo và màn hình admin, tạm thời làm tay. Kịp ngày.
- Giảm chất lượng có kiểm soát: chạy một server, chưa tự scale, ghi thành nợ kỹ thuật có hạn trả.
- Thêm người: chỉ có ích khi việc chia được và có người quen codebase.

Nên đề xuất cắt phạm vi trước, vì phần còn lại vẫn dùng thật được. Phương án nào cũng giữ bảo mật, tính đúng của tiền và sao lưu dữ liệu.

## 3. Giải thích kiến trúc bằng thời gian làm tính năng sau

PM khó quyết khi nghe "phải theo clean architecture". Câu này thì quyết được: "Bỏ lớp tách cổng thanh toán thì thêm cổng thứ hai sẽ mất 3 tuần thay vì 3 ngày." Con số phải do team bạn ước lượng. Ghi lại quyết định, kèm ngày xem lại.

## Câu hỏi nối tiếp

- **PM chọn phương án bạn thấy rủi ro thì sao?** Ghi rủi ro bằng văn bản, rồi làm hết sức theo quyết định đó.
- **Làm sao để nợ kỹ thuật được trả?** Đưa vào roadmap với ngày cụ thể.
- **Bẫy:** Nhận giữ nguyên phạm vi rồi lặng lẽ bỏ test. PM tưởng chất lượng vẫn như cũ và chỉ biết khi lỗi đã lên production.
