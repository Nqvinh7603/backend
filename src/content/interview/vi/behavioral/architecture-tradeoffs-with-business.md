---
title: "PM muốn ra MVP sớm hơn một tháng, business coi kiến trúc là chi phí thừa: bạn phản hồi thế nào?"
level: senior
access: pro
order: 530
subtopic: estimation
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
---

## Trả lời ngắn

Ra sớm hơn **được, nhưng phải đổi một thứ khác**: phạm vi, chất lượng tạm thời hoặc nguồn lực. Đưa **phương án có hệ quả rõ**, giữ **thứ không được cắt**, và nói kiến trúc bằng **ngôn ngữ business**: rủi ro, chi phí thay đổi, tốc độ ra tính năng sau này.

```mermaid
flowchart TD
  Y["PM muốn ra sớm 1 tháng"] --> S["Cắt phạm vi từ dưới lên"]
  S --> Q["Giảm chất lượng có kiểm soát"]
  Q --> N["Giữ: bảo mật, tiền, dữ liệu"]
  N --> D["Ghi nợ kỹ thuật, có hạn"]
  D --> P["PM chọn phương án"]
```

**3 ý phải nói:**

1. Ra sớm = **đổi phạm vi, chất lượng tạm thời hoặc nguồn lực**; đưa lựa chọn và rủi ro để **PM quyết**, không âm thầm cắt test.
2. Có danh sách **không được cắt**: bảo mật, tiền và dữ liệu của khách.
3. **Nợ kỹ thuật có chủ đích**, có mốc trả ("trước khi vượt 1.000 đơn/ngày"); nói kiến trúc bằng **rủi ro và chi phí thay đổi**.

## 1. Phản hồi yêu cầu ra sớm theo các bước nào?

1. **Cắt phạm vi**: xếp tính năng theo giá trị, cắt từ dưới lên; tìm bản "đủ dùng" (một cổng thanh toán thay vì ba).
2. **Giảm chất lượng có kiểm soát**: chấp nhận một instance, cấu hình thủ công, nhưng **có backup và giám sát cơ bản**.
3. **Ghi nợ kỹ thuật** vào backlog với tác động và thời hạn ("trước khi vượt 1.000 đơn/ngày phải làm X").
4. **Đưa lựa chọn và rủi ro cho PM quyết định**: không tự âm thầm cắt test.

## 2. Câu trả lời mẫu nghe thế nào?

> "Ra sớm một tháng được nếu mình bỏ hai cổng thanh toán phụ và làm admin bằng script. Mình vẫn giữ test cho luồng thanh toán và backup DB, vì sai ở đó là mất tiền khách. Phần nợ này mình ghi lại, cần trả trước khi vượt 1.000 đơn/ngày. Anh/chị chọn giúp phương án nào?"

## 3. Vì sao business coi kiến trúc là chi phí thừa?

Lợi ích của kiến trúc là **thứ không xảy ra** (sự cố, viết lại) và **đến muộn**; còn chi phí thì thấy ngay. Thuyết phục bằng:
- **Số liệu**: lead time, tần suất incident, thời gian onboarding, chi phí hạ tầng.
- **Nối với mục tiêu của họ**: "tách module thanh toán giúp thêm cổng mới trong 3 ngày thay vì 3 tuần".
- **Làm dần trong luồng tính năng**, không xin "3 tháng refactor".

## 4. Kiến trúc sư trong team hiện đại làm gì?

Không phải người vẽ sơ đồ rồi giao xuống, mà là người làm rõ driver, đưa phương án và trade-off, ghi quyết định (ADR), viết code ở phần rủi ro nhất, dựng guardrail tự động, và giúp team tự quyết định tốt.

## Câu hỏi nối tiếp

- **Khung câu trả lời thế nào?** Tam giác phạm vi, thời gian, chất lượng/nguồn lực; kèm ví dụ đã đàm phán (cắt gì, nợ gì, trả nợ khi nào).
- **Nợ kỹ thuật nào chấp nhận được?** Nợ có chủ đích, thận trọng; không chấp nhận nợ do cẩu thả.
- **Bẫy:** "Thêm người là ra sớm hơn." Luật Brooks: thêm người vào dự án trễ làm nó trễ hơn.
