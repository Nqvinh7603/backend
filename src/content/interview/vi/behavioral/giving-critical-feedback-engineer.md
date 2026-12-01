---
title: "Bạn góp ý tiêu cực cho đồng nghiệp thế nào, kể cả khi lỗi nghiêm trọng?"
level: mid
access: pro
order: 610
subtopic: people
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
---

## Trả lời ngắn

Góp ý **riêng tư, sớm, cụ thể** theo **SBI**: tình huống, hành vi quan sát được, ảnh hưởng; rồi hỏi góc nhìn của họ và thống nhất bước tiếp theo. Nói về **hành vi và hệ quả**, không nói về con người.

```mermaid
flowchart TD
  S["Situation: buổi demo thứ Ba"] --> B["Behavior: merge khi CI đỏ"]
  B --> I["Impact: staging hỏng 2 giờ"]
  I --> Q["Hỏi: bạn thấy sao?"]
  Q --> A["Thống nhất cách tránh"]
```

**3 ý phải nói:**

1. **Riêng tư, sớm, cụ thể**; khen công khai, góp ý riêng tư.
2. **SBI**: tình huống, hành vi, ảnh hưởng, rồi **hỏi góc nhìn của họ**; nói về hành vi, không nói về con người.
3. Lỗi nghiêm trọng: comment **vấn đề, vì sao, hướng sửa, đề nghị giúp**, nhắn riêng trước; code do AI viết thì **tác giả vẫn phải giải thích được**.

## 1. SBI là gì?

- **Situation**: "Trong buổi demo thứ Ba…"
- **Behavior**: "…bạn đã merge PR khi CI còn đỏ…"
- **Impact**: "…staging hỏng hai giờ, QA không test được."

Sau đó hỏi: "Bạn thấy chuyện gì đã xảy ra?" và cùng thống nhất cách tránh lần sau.

## 2. Comment cho lỗi nghiêm trọng của người mới?

| Kém | Tốt |
|---|---|
| "Sai rồi, SQL injection." | "Chỗ này nối chuỗi từ request vào SQL, người dùng chèn `' OR 1=1 --` là đọc được dữ liệu người khác. Dùng `PreparedStatement` hoặc tham số JPA là hết. Cần thì mình pair 15 phút." |

- Gắn nhãn **chặn merge**.
- **Nhắn riêng** trước để họ không bị bất ngờ.

## 3. PR do AI viết mà tác giả không giải thích được?

- **Không merge**, biến thành buổi học: nhờ họ giải thích từng phần, cùng chạy test, thử edge case.
- Quy tắc team: dùng AI thoải mái, nhưng **tác giả phải giải thích được từng dòng**, vì người chịu trách nhiệm là tác giả.

## 4. Câu chuyện mẫu (STAR rút gọn)

> "Một bạn mid thường gửi PR thiếu test. Mình hẹn 1:1, đưa ba ví dụ cụ thể và hai sự cố liên quan. Bạn ấy nói không biết test phần gọi Kafka. Mình pair một buổi về Testcontainers; hai sprint sau các PR của bạn ấy đều có integration test."

## Câu hỏi nối tiếp

- **Họ phản ứng tiêu cực thì sao?** Lắng nghe, ghi nhận cảm xúc, quay lại dữ kiện; không cần chốt ngay trong buổi đó.
- **Góp ý cho người cấp cao hơn?** Vẫn SBI, nhưng hỏi nhiều hơn khẳng định và chọn lúc riêng tư.
- **Bẫy:** "Kẹp góp ý giữa hai lời khen." Người nghe dễ bỏ lỡ thông điệp chính; nói thẳng và tử tế hiệu quả hơn.

::::deep[Vì sao nói về hành vi chứ không về tính cách]
"Bạn cẩu thả" là phán xét con người: người nghe chỉ có thể phòng thủ. "Bạn merge khi CI đỏ, staging hỏng hai giờ" là dữ kiện: người nghe có thể đồng ý, giải thích bối cảnh, và cùng sửa. Hành vi thay đổi được; tính cách thì không, nên góp ý gắn với hành vi mới dẫn tới bước tiếp theo cụ thể.
::::
