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

Đặt quy tắc ở **mức rẻ nhất mà đủ chắc**. Quy ước chỉ nằm trong đầu reviewer thì **với agent nó không tồn tại**; nhắc lần ba thì viết check.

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

## 1. Bốn mức đặt quy tắc?

Giống dạy người mới: điều cần hiểu thì ghi vào sổ tay; điều luôn đúng thì gắn vào máy (máy tự báo); điều cấm thì khoá cửa; điều cần phán đoán thì hỏi người có kinh nghiệm.

| Loại quy tắc | Đặt ở |
|---|---|
| Cần hiểu ngữ cảnh | AGENTS.md |
| Luôn đúng | check tự động: ArchUnit, linter |
| Tuyệt đối cấm | hook, quyền, CI chặn |
| Cần phán đoán | người review |

## 2. ArchUnit có lý do trông thế nào?

```java
noClasses().that().resideInAPackage("..controller..")
    .should().dependOnClassesThat().resideInAPackage("..repository..")
    .because("controller gọi service; truy cập dữ liệu nằm ở tầng service");
```

Code cũ còn vi phạm thì dùng `FreezingArchRule` để chỉ chặn vi phạm mới.

## 3. Vì sao tốc độ của check quan trọng?

Agent sửa và chạy check nhiều vòng; check chậm thì agent bỏ qua hoặc tốn nhiều thời gian. Đo bằng tỉ lệ PR merge không cần sửa và số vòng CI mỗi PR.

## Câu hỏi nối tiếp

- **AGENTS.md có đủ không?** Chỉ là nhắc nhở; điều luôn đúng phải thành check.
- **Quy tắc trong wiki thì sao?** Agent không đọc, coi như không tồn tại.
- **Bẫy:** "Nhắc agent trong review mỗi lần là được." Nhắc mãi tốn công; lần thứ ba thì viết thành check.
