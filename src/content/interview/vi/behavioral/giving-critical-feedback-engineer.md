---
title: "Bạn góp ý tiêu cực cho đồng nghiệp thế nào, kể cả khi lỗi nghiêm trọng?"
level: mid
access: pro
order: 610
subtopic: people
tier: extended
tags: [feedback, communication, mentoring]
posts: [mentoring-cho-senior-engineer, code-review-bat-dong-va-review-mau]
related: [handling-technical-disagreement, mentoring-story-star, code-review-what-to-look-for]
quiz:
  question: "Một đồng nghiệp nhiều lần merge code thiếu test, gây lỗi production. Cách góp ý page khuyên là gì?"
  options:
    - "Nêu chuyện này ở standup để cả team cùng rút kinh nghiệm"
    - "Báo thẳng manager để manager xử lý"
    - "Nhắc chung chung rằng bạn ấy cần cẩn thận hơn"
    - "Nói riêng và sớm theo SBI, rồi hỏi góc nhìn của họ"
  answer: 3
  why: "Góp ý riêng tư, sớm, cụ thể theo SBI (tình huống, hành vi, ảnh hưởng), rồi hỏi góc nhìn của họ. Nêu trước team là góp ý công khai; nhắc chung chung thì không chỉ ra hành vi nào cần đổi."
  wrong:
    - "Phê bình trước cả team làm người đó mất mặt và phòng thủ, khó thay đổi hành vi hơn."
    - "Bỏ qua bước nói trực tiếp là mất lòng tin. Chỉ nên báo manager khi đã góp ý riêng mà không đổi."
    - "Cẩn thận hơn không chỉ ra hành vi nào cần đổi, ở đây là merge khi chưa có test, và ảnh hưởng của nó."
---

## Trả lời ngắn

Góp ý **riêng tư, sớm, cụ thể** theo **SBI**: tình huống, hành vi quan sát được, ảnh hưởng; rồi hỏi góc nhìn của họ. Nói về **hành vi**, không về con người.

```mermaid
flowchart TD
  S["Situation: buổi demo thứ Ba"] --> B["Behavior: merge khi CI đỏ"]
  B --> I["Impact: staging hỏng 2 giờ"]
  I --> Q["Hỏi: bạn thấy sao?"]
  Q --> A["Thống nhất cách tránh"]
```

**3 ý phải nói:**

1. Riêng tư và sớm.
2. SBI: tình huống, hành vi, ảnh hưởng.
3. Hỏi góc nhìn rồi thống nhất.

## 1. Vì sao riêng tư và sớm?

Giống bác sĩ báo kết quả xét nghiệm: nói riêng, nói ngay khi có, nói đúng chỉ số, không nói "anh sống không lành mạnh". Góp ý trước cả team làm người nghe phòng thủ; để lâu thì cả hai đều quên chi tiết.

## 2. Nói theo SBI thế nào?

Câu mẫu: "Ở buổi demo thứ Ba (**tình huống**), PR thanh toán được merge khi CI còn đỏ (**hành vi**), nên staging hỏng 2 giờ và team QA phải chờ (**ảnh hưởng**). Bạn thấy chuyện đó thế nào?"

- Nêu hành vi **nhìn thấy được**, không đoán ý ("bạn cẩu thả").
- Nêu ảnh hưởng thật, có số liệu nếu được.

## 3. Sau khi góp ý thì sao?

- **Lắng nghe**: có thể có lý do (bị ép deadline, CI hay lỗi vặt).
- **Thống nhất hành động cụ thể**: bật chặn merge khi CI đỏ, cặp review một tuần.
- **Theo dõi** sau 1–2 tuần; tiến bộ thì ghi nhận. Lặp lại nhiều lần thì mới đưa lên manager.

## Câu hỏi nối tiếp

- **Người đó là senior hơn bạn?** Vẫn SBI, tập trung vào ảnh hưởng tới dự án; hỏi nhiều hơn khẳng định.
- **Họ phản ứng gay gắt?** Dừng lại, hẹn nói tiếp khi cả hai bình tĩnh.
- **Bẫy:** nêu chuyện ở standup "để cả team rút kinh nghiệm", hoặc nhắc chung chung "cẩn thận hơn".
