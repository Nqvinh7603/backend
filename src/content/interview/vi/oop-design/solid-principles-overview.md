---
title: "SOLID là gì và vì sao cần nó trong công việc hằng ngày?"
level: junior
access: free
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
---

## Trả lời ngắn

**SOLID** là năm nguyên tắc giúp **code dễ thay đổi**: **S**ingle Responsibility, **O**pen/Closed, **L**iskov Substitution, **I**nterface Segregation, **D**ependency Inversion. Mục tiêu chung: **giảm coupling, tăng cohesion**.

```mermaid
flowchart TD
  S["SOLID"] --> L["Coupling thấp"]
  S --> H["Cohesion cao"]
  L --> X["Một thay đổi nghiệp vụ<br/>chạm ít chỗ"]
  H --> X
  X --> T["Dễ test, đổi rẻ"]
```

**3 ý phải nói:**

1. Năm nguyên tắc: **một lý do để thay đổi**, mở rộng không sửa code cũ, **lớp con thay được lớp cha**, interface nhỏ theo client, **phụ thuộc abstraction**.
2. Mục tiêu: **coupling thấp, cohesion cao**; với Spring, DIP, SRP, OCP đến khá tự nhiên qua **DI**.
3. Là **heuristic, không phải luật**; chỉ áp khi có **áp lực thay đổi** thật.

## 1. Mỗi nguyên tắc vi phạm trông thế nào hằng ngày?

| Nguyên tắc | Dấu hiệu vi phạm | Cách sửa thường gặp |
|---|---|---|
| SRP | `OrderService` 2.000 dòng vừa tính giá, gửi mail, xuất PDF | tách `PricingService`, `OrderNotifier` |
| OCP | thêm phương thức thanh toán là sửa `switch` ở 5 chỗ | Strategy + đăng ký bean |
| LSP | lớp con ném `UnsupportedOperationException` | tách interface, đổi hierarchy |
| ISP | implement interface 15 method, 10 cái để trống | chia interface theo vai trò |
| DIP | service `new MySqlOrderDao()` trực tiếp | phụ thuộc `OrderRepository`, tiêm qua constructor |

## 2. Spring hỗ trợ SOLID thế nào?

Phần lớn đến tự nhiên:
- **DIP**: constructor injection.
- **SRP**: một bean một trách nhiệm.
- **OCP**: tiêm `List<PaymentHandler>` để mở rộng.

## 3. Lợi ích đo được là gì?

- **Diff** của một tính năng nhỏ hơn.
- **Ít merge conflict** vì mỗi người sửa file khác nhau.
- **Unit test** không cần dựng cả context.

## 4. Áp SOLID có lúc nào sai?

SOLID là **heuristic, không phải luật**. Áp máy móc dẫn tới over-engineering:
- interface cho mọi class chỉ có một implementation;
- chia class quá vụn tới mức đọc một luồng phải mở 12 file.

Áp khi có **áp lực thay đổi thực tế** (rule of three), không áp trước.

## Câu hỏi nối tiếp

- **Interviewer hay đào sâu gì?** "Trách nhiệm trong SRP là gì?", "DIP khác DI ra sao?", "OCP có luôn tốt?".
- **Trả lời sao cho thuyết phục?** Mỗi chữ cái một ví dụ thật từ dự án, kể cả lần áp sai.
- **Bẫy:** "SRP nghĩa là class chỉ làm một việc / có một method." Nó nói về một nguồn lý do thay đổi.
