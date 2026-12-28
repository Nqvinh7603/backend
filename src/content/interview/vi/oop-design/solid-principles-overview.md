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

SOLID là năm nguyên tắc giúp code dễ thay đổi: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.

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
2. Spring DI giúp nhiều nhất cho DIP và OCP.
3. Là heuristic, chỉ áp khi có áp lực thay đổi.

## 1. Sửa phần gửi mail, test tính giá không compile nữa

`OrderService` dài 2.000 dòng. Bạn thêm một tham số constructor cho phần gửi mail, thế là mọi test tính giá hỏng theo dù công thức không đổi. Đó là vi phạm chữ S. Dấu hiệu của cả năm chữ:

| Nguyên tắc | Dấu hiệu vi phạm | Cách sửa |
|---|---|---|
| SRP | một class vừa tính giá, gửi mail, xuất PDF | tách `PricingService`, `OrderNotifier` |
| OCP | thêm cách thanh toán là sửa `switch` ở 5 chỗ | Strategy |
| LSP | lớp con ném `UnsupportedOperationException` | tách interface |
| ISP | implement 15 method, 10 cái để trống | chia interface theo vai trò |
| DIP | service tự `new MySqlOrderDao()` | phụ thuộc interface, inject qua constructor |

## 2. Phần Spring làm sẵn cho bạn

Service khai một interface trong constructor và Spring đưa implementation vào, thế là có DIP. Inject `List<PaymentHandler>` thì thêm cách thanh toán chỉ là thêm một bean. SRP, LSP và ISP thì bạn phải tự giữ.

## 3. Đọc một luồng phải mở 12 file

Chuyện này xảy ra khi áp SOLID máy móc: class nào cũng có interface dù chỉ một implementation, `if` nào cũng thành Strategy.

Cứ viết thẳng trước. Khi cùng một kiểu thay đổi lặp tới lần thứ ba (rule of three) thì tách.

## Câu hỏi nối tiếp

- **Nhìn vào đâu để biết SOLID có ích?** Diff của tính năng mới nhỏ đi, ít merge conflict, unit test không phải dựng cả Spring.
- **DIP khác DI ra sao?** DIP là nguyên tắc: phụ thuộc vào interface. DI là kỹ thuật đưa object từ ngoài vào.
- **Bẫy:** Hiểu SRP là mỗi class một method thì code vỡ vụn. SRP nói về lý do thay đổi, một class có thể nhiều method.
