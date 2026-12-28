---
title: "40% PR của coding agent bị trả về vì sai quy ước mà “ai trong team cũng biết”. Bạn đặt các quy ước đó ở đâu?"
level: senior
access: pro_only
order: 750
subtopic: ai-written-code
tags: [ai-agent, archunit, architecture-test, guardrails]
posts: [codebase-than-thien-voi-ai-agent]
related: [agent-disables-flaky-tests, how-to-test-llm-output, function-calling-who-executes-tools]
quiz:
  question: "Reviewer lần thứ ba nhắc agent: controller không được gọi thẳng repository. Đặt quy ước này ở đâu?"
  options:
    - "Check tự động (ArchUnit) có `because(...)` chỉ cách sửa"
    - "Nhắc lại trong comment của PR mỗi lần agent vi phạm quy ước"
    - "Ghi vào wiki của team để người mới đọc khi onboard"
    - "Giữ trong đầu reviewer, vì ai trong team cũng đã biết"
  answer: 0
  why: "Quy tắc luôn đúng thì đặt thành check tự động; `because(...)` biến lỗi đỏ thành hướng dẫn sửa mà agent đọc được. Quy ước chỉ nằm trong đầu reviewer hay wiki thì với agent nó không tồn tại."
  wrong:
    - "Agent không nhớ comment của PR trước, nên lần sau vẫn vi phạm và reviewer lại tốn công nhắc."
    - "Agent không đọc wiki khi viết code, và wiki không chặn được PR nào vi phạm."
    - "Agent không hỏi được reviewer trước khi viết code. Biết ngầm thì lỗi chỉ lộ ra ở bước review, lần nào cũng vậy."
---

## Trả lời ngắn

Quy tắc luôn đúng thì thành check tự động, kèm cách sửa. Điều cần giải thích để trong AGENTS.md. Quy ước chỉ nằm trong đầu reviewer thì agent không biết.

```mermaid
flowchart TD
  A["Nhận xét review<br/>lặp lần thứ ba"] --> B["Viết thành check"]
  B --> C["because: cách sửa"]
  C --> D["Agent chạy check<br/>dưới 60 s"]
  D -->|"đỏ"| E["Agent đọc lỗi, tự sửa"]
```

**3 ý phải nói:**

1. Luôn đúng thì thành check tự động.
2. `because(...)` biến lỗi thành hướng dẫn sửa.
3. Check phải nhanh để agent chạy trong vòng lặp.

## 1. Viết quy ước bằng ArchUnit

`OrderController` gọi thẳng `OrderRepository`. Reviewer nhắc ở PR đầu, agent sửa, rồi hai PR sau lại y như vậy vì agent không nhớ comment của PR cũ. Ghi lên wiki cũng thế, lúc viết code nó không mở wiki ra đọc. Tới lần thứ ba thì viết thành test:

```java
noClasses().that().resideInAPackage("..controller..")
    .should().dependOnClassesThat().resideInAPackage("..repository..")
    .because("controller gọi service; truy cập dữ liệu nằm ở tầng service");
```

Test đỏ in luôn câu trong `because(...)`, agent đọc là biết phải gọi qua service.

## 2. Bỏ qua vi phạm cũ bằng FreezingArchRule

Vừa bật rule đã đỏ hàng loạt thì bọc nó bằng `FreezingArchRule`. Các vi phạm đang có được ghi vào một danh sách, từ đó chỉ vi phạm mới làm test đỏ. Sửa chỗ cũ nào thì chỗ đó tự rời danh sách.

## 3. Quy tắc đặt ở AGENTS.md, hook, CI

Vì sao module thanh toán tách riêng là chuyện cần giải thích, nên để trong AGENTS.md. Việc tuyệt đối cấm, như push thẳng vào main, thì chặn bằng quyền, hook hoặc CI. Thiết kế nào hợp hơn thì người review quyết.

## 4. Giữ check dưới 60 giây

Agent sửa rồi chạy lại nhiều vòng trong một PR, check chậm thì dễ bị bỏ qua. Muốn biết cách này có tác dụng, theo dõi tỉ lệ PR merge không phải sửa và số vòng CI mỗi PR.

## Câu hỏi nối tiếp

- **AGENTS.md có đủ không?** Không. Agent có thể đọc rồi vẫn làm sai, còn check thì chặn được PR.
- **Ai viết rule mới?** Agent viết được, nhưng phải thấy rule đỏ trên một vi phạm thật rồi mới merge.
- **Bẫy:** Trả lời "reviewer nhắc kỹ hơn" thì tuần sau vẫn 40% PR bị trả về, reviewer tốn giờ.
