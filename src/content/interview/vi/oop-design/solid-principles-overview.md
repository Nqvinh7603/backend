---
title: "SOLID là gì và vì sao cần nó trong công việc hằng ngày?"
level: junior
access: free
order: 210
subtopic: solid
tags: [solid, design-principles]
posts: [solid-voi-vi-du-java]
related: [srp-and-interface-segregation, open-closed-principle, liskov-substitution-principle, dependency-inversion-vs-injection]
---

## Trả lời ngắn

**SOLID** là năm nguyên tắc thiết kế class giúp **code dễ thay đổi**: **S**ingle Responsibility (một lý do để thay đổi), **O**pen/Closed (mở rộng mà không sửa code cũ), **L**iskov Substitution (lớp con thay được lớp cha), **I**nterface Segregation (interface nhỏ theo nhu cầu client), **D**ependency Inversion (phụ thuộc abstraction). Mục tiêu chung: **giảm coupling, tăng cohesion** để một thay đổi nghiệp vụ chỉ chạm ít chỗ và dễ test.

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

## Tóm tắt

- SOLID = năm nguyên tắc để thay đổi rẻ.
- Mục tiêu: coupling thấp, cohesion cao.
- Spring cho sẵn DIP, SRP, OCP qua DI.
- Heuristic, không phải luật; áp khi có áp lực thay đổi.

## Câu hỏi nối tiếp

- **Interviewer hay đào sâu gì?** "Trách nhiệm trong SRP là gì?", "DIP khác DI ra sao?", "OCP có luôn tốt?".
- **Trả lời sao cho thuyết phục?** Mỗi chữ cái một ví dụ thật từ dự án, kể cả lần áp sai.
- **Bẫy:** "SRP nghĩa là class chỉ làm một việc / có một method." Nó nói về một nguồn lý do thay đổi.
