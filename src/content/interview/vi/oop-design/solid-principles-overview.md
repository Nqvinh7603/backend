---
title: "SOLID là gì và vì sao cần nó trong công việc hằng ngày?"
level: junior
access: free
order: 100
tags: [solid, design-principles]
posts: [solid-voi-vi-du-java]
related: [srp-and-interface-segregation, open-closed-principle, liskov-substitution-principle, dependency-inversion-vs-injection]
---

## Trả lời ngắn

SOLID là năm nguyên tắc thiết kế class giúp code dễ thay đổi: Single Responsibility (một lý do để thay đổi), Open/Closed (mở rộng mà không sửa code cũ), Liskov Substitution (lớp con thay được lớp cha), Interface Segregation (interface nhỏ theo nhu cầu client), Dependency Inversion (phụ thuộc vào abstraction). Mục tiêu chung là giảm coupling, tăng cohesion để một thay đổi nghiệp vụ chỉ chạm ít chỗ và test được dễ.

## Giải thích sâu

| Nguyên tắc | Dấu hiệu vi phạm hằng ngày | Cách sửa thường gặp |
|---|---|---|
| SRP | `OrderService` 2.000 dòng vừa tính giá, gửi mail, xuất PDF | Tách `PricingService`, `OrderNotifier` |
| OCP | Thêm phương thức thanh toán là sửa `switch` ở 5 chỗ | Strategy + đăng ký bean |
| LSP | Lớp con ném `UnsupportedOperationException` | Tách interface, đổi hierarchy |
| ISP | Implement interface 15 method, 10 cái để trống | Chia interface theo vai trò |
| DIP | Service `new MySqlOrderDao()` trực tiếp | Phụ thuộc `OrderRepository`, tiêm qua constructor |

Trong Spring, phần lớn đến tự nhiên: constructor injection (DIP), một bean một trách nhiệm (SRP), `List<PaymentHandler>` tiêm vào để mở rộng (OCP).

Lợi ích đo được: diff của một tính năng nhỏ hơn, ít merge conflict vì mỗi người sửa file khác nhau, unit test không cần dựng cả context.

Nhưng SOLID là heuristic, không phải luật. Áp máy móc dẫn tới over-engineering: interface cho mọi class chỉ có một implementation, chia class quá vụn tới mức đọc một luồng phải mở 12 file.

## Mẹo trả lời / Câu hỏi nối tiếp

- Mỗi chữ cái nên kèm một ví dụ thật từ dự án, kể cả lần bạn áp sai.
- Interviewer hay đào sâu: "SRP: trách nhiệm là gì?", "DIP khác DI ra sao?", "OCP có luôn tốt?".
- Senior: nói SOLID phục vụ mục tiêu thay đổi rẻ; áp khi có áp lực thay đổi thực tế (rule of three), không áp trước.
- **Hiểu lầm thường gặp:** "SRP nghĩa là class chỉ làm một việc / có một method". Nó nói về một nguồn lý do thay đổi.
