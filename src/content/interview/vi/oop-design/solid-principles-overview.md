---
title: "SOLID là gì và vì sao cần nó trong công việc hằng ngày?"
level: junior
access: pro
order: 210
subtopic: solid
tags: [solid, design-principles]
posts: [solid-voi-vi-du-java]
related: [srp-and-interface-segregation, open-closed-principle, liskov-substitution-principle, dependency-inversion-vs-injection]
quiz:
  question: "Team mới học SOLID, muốn thêm interface cho mọi class và Strategy cho mọi `if`. Lời khuyên đúng là gì?"
  options:
    - "Nên làm, áp SOLID càng sớm càng ít nợ kỹ thuật"
    - "Chỉ áp SRP, bốn nguyên tắc còn lại là lý thuyết"
    - "SOLID là heuristic; chỉ áp khi có áp lực thay đổi thật"
    - "Bỏ SOLID, vì Spring DI đã lo hết mọi thứ"
  answer: 2
  why: "SOLID là heuristic, không phải luật; áp nơi không có áp lực thay đổi chỉ thêm lớp và độ phức tạp. Áp máy móc từ sớm không giảm nợ mà tạo trừu tượng thừa."
  wrong:
    - "Interface và Strategy ở chỗ không bao giờ đổi chính là nợ: thêm lớp phải đọc, phải sửa mà không ai cần."
    - "Cả năm nguyên tắc đều dùng được trong thực tế, như DIP để dễ test hay LSP khi kế thừa. Vấn đề là áp đúng chỗ."
    - "Spring DI chỉ lo việc nối dependency. Class ôm nhiều việc hay lớp con phá hợp đồng thì DI không cứu được."
---

## Trả lời ngắn

**SOLID** là năm nguyên tắc giúp **code dễ thay đổi**: Single Responsibility, Open/Closed, Liskov, Interface Segregation, Dependency Inversion.

```mermaid
flowchart TD
  S["SOLID"] --> L["Coupling thấp"]
  S --> H["Cohesion cao"]
  L --> X["Một thay đổi nghiệp vụ<br/>chạm ít chỗ"]
  H --> X
  X --> T["Dễ test, đổi rẻ"]
```

**3 ý phải nói:**

1. Mỗi chữ cái gắn một ví dụ thật.
2. Spring DI cho DIP, SRP, OCP khá tự nhiên.
3. Là heuristic, chỉ áp khi có áp lực thay đổi.

## 1. Mỗi nguyên tắc vi phạm trông thế nào?

Giống tủ đồ nghề chia ngăn: mỗi ngăn một loại, thêm dụng cụ mới không phải dọn lại cả tủ.

| Nguyên tắc | Dấu hiệu vi phạm | Cách sửa |
|---|---|---|
| SRP | `OrderService` 2.000 dòng vừa tính giá, gửi mail, xuất PDF | tách `PricingService`, `OrderNotifier` |
| OCP | thêm cách thanh toán là sửa `switch` ở 5 chỗ | Strategy |
| LSP | lớp con ném `UnsupportedOperationException` | tách interface |
| ISP | implement 15 method, 10 cái để trống | chia interface theo vai trò |
| DIP | service tự `new MySqlOrderDao()` | phụ thuộc interface, tiêm qua constructor |

## 2. Spring hỗ trợ thế nào?

- **DIP**: constructor injection.
- **SRP**: mỗi bean một trách nhiệm.
- **OCP**: tiêm `List<PaymentHandler>`, thêm handler là thêm bean.

## 3. Áp SOLID có lúc nào sai?

Có, khi áp máy móc:
- interface cho mọi class chỉ có một implementation;
- chia class vụn tới mức đọc một luồng phải mở 12 file.

Chỉ áp khi thay đổi thật sự lặp lại (rule of three).

## Câu hỏi nối tiếp

- **Lợi ích đo được?** Diff tính năng nhỏ hơn, ít merge conflict, unit test không cần dựng cả Spring.
- **Interviewer hay đào gì?** "Trách nhiệm trong SRP là gì?", "DIP khác DI ra sao?".
- **Bẫy:** "SRP là class chỉ có một method." Nó nói về một nguồn lý do thay đổi.
