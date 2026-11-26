---
title: "Property trong application.properties bị ghi đè bởi giá trị khác thì kiểm tra gì? Nên dùng @Value hay @ConfigurationProperties?"
level: mid
access: pro
order: 90
tags: [configuration, properties, profiles]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works]
---

## Trả lời ngắn

Spring Boot gộp nhiều nguồn property theo thứ tự ưu tiên; nguồn cao hơn thắng. Thứ tự rút gọn từ cao xuống: tham số command line → biến môi trường/system property → file profile (`application-prod.yml`) → `application.yml` bên ngoài jar → bên trong jar. Vì vậy hãy kiểm tra biến môi trường (ví dụ `SERVER_PORT` trong Kubernetes), profile đang active và file config bên ngoài. Với nhóm cấu hình, dùng `@ConfigurationProperties` vì có kiểu, validate và gom nhóm; `@Value` chỉ hợp cho một giá trị lẻ.

## Giải thích sâu

Cách điều tra nhanh: gọi `/actuator/env/my.prop` để xem giá trị cuối cùng và nó đến từ property source nào. Các nguyên nhân hay gặp:

- Biến môi trường dạng relaxed binding: `PAYMENT_TIMEOUT` ghi đè `payment.timeout`.
- Profile active khác dự kiến (`SPRING_PROFILES_ACTIVE`), hoặc file `application-{profile}` ghi đè.
- Config server/ConfigMap mount thành `config/application.yml` cạnh jar.
- Test dùng `@TestPropertySource` hoặc `properties = ...` có ưu tiên cao.

So sánh hai cách đọc cấu hình:

| | `@Value("${x}")` | `@ConfigurationProperties("x")` |
|---|---|---|
| Kiểu | String/cast đơn giản, có SpEL | Bind vào record/class có kiểu, `Duration`, `DataSize`, list, map |
| Validate | Không | `@Validated` + `@NotNull`, `@Min` |
| Relaxed binding | Hạn chế | Đầy đủ |
| Metadata/IDE | Không | Có autocomplete qua configuration processor |

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

Đăng ký bằng `@ConfigurationPropertiesScan` hoặc `@EnableConfigurationProperties`. App sẽ fail ngay lúc khởi động nếu thiếu giá trị bắt buộc, thay vì lỗi muộn trên production.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: secret không đặt trong file, mà lấy từ biến môi trường hoặc secret manager (Vault, AWS Secrets Manager).
- Ý ghi điểm: dùng `spring.config.import` để nạp nguồn ngoài, và fail fast khi config thiếu.
- `@RefreshScope` (Spring Cloud) cho phép đổi config runtime, nhưng có chi phí và cần cẩn thận.
- **Hiểu lầm thường gặp:** "file trong jar là nguồn sự thật". Nó có ưu tiên thấp nhất; mọi thứ ở ngoài đều có thể ghi đè.
