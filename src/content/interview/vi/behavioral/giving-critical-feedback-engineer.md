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
  question: "Một đồng nghiệp nhiều lần merge code thiếu test, gây lỗi production. Nên góp ý thế nào?"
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

Nói riêng, nói sớm, theo SBI: tình huống, hành vi quan sát được, ảnh hưởng. Sau đó hỏi góc nhìn của họ và thống nhất cách tránh.

```mermaid
flowchart TD
  S["Situation: buổi demo thứ Ba"] --> B["Behavior: merge khi CI đỏ"]
  B --> I["Impact: staging hỏng 2 giờ"]
  I --> Q["Hỏi: bạn thấy sao?"]
  Q --> A["Thống nhất cách tránh"]
```

**3 ý phải nói:**

1. Nói riêng, trong một hai ngày.
2. Nêu hành vi, không phán xét con người.
3. Chốt hành động và ngày xem lại.

## 1. Góp ý riêng và sớm sau khi sự việc xảy ra

Chiều thứ Ba, PR thanh toán được merge khi CI còn đỏ, staging hỏng 2 giờ ngay trong buổi demo. Nêu chuyện này ở standup sáng hôm sau thì người merge sẽ lo bảo vệ mình trước cả team. Nhắn riêng, hẹn 15 phút trong một hai ngày tới. Để hai tuần thì cả hai đã quên chi tiết.

## 2. Câu góp ý theo SBI

"Ở buổi demo thứ Ba, PR thanh toán được merge khi CI còn đỏ, nên staging hỏng 2 giờ và QA phải chờ. Bạn thấy chuyện đó thế nào?"

Câu này lần lượt nêu tình huống, hành vi và ảnh hưởng, điều nào cũng kiểm lại được. "Bạn cẩu thả" là nhận xét về tính cách, người nghe chỉ còn cách cãi lại. Lỗi nghiêm trọng càng cần bám vào sự việc.

## 3. Thống nhất hành động rồi xem lại sau 1–2 tuần

Nghe lý do trước. Có thể họ bị ép deadline, hoặc CI hay đỏ vô cớ nên mọi người quen bỏ qua. Khi đó cần sửa test chập chờn và bật chặn merge khi CI đỏ.

Xem lại đúng hẹn, có tiến bộ thì ghi nhận. Đã góp ý riêng mà vẫn lặp lại thì mới báo manager.

## Câu hỏi nối tiếp

- **Người đó senior hơn bạn thì sao?** Vẫn dùng SBI, nói về ảnh hưởng tới dự án, hỏi nhiều hơn.
- **Họ phản ứng gay gắt?** Dừng lại, hẹn nói tiếp khi cả hai bình tĩnh.
- **Bẫy:** Chỉ nhắc "lần sau cẩn thận hơn". Người nghe không biết phải đổi gì, nên tuần sau vẫn merge khi CI đỏ.
