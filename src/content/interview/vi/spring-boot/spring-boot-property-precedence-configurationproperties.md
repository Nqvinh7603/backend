---
title: "Property trong application.properties bị ghi đè bởi giá trị khác thì kiểm tra gì? Nên dùng @Value hay @ConfigurationProperties?"
level: mid
access: pro
order: 230
subtopic: boot-config
tags: [configuration, properties, profiles]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works]
---

## Trả lời ngắn

Spring Boot gộp nhiều **nguồn property** theo thứ tự ưu tiên, **nguồn cao hơn thắng**. Rút gọn từ cao xuống: tham số command line → Java system property (`-D`) → biến môi trường OS → file profile ngoài jar (`application-prod.yml`) → `application.yml` ngoài jar → file profile trong jar → `application.yml` trong jar. Nhóm cấu hình thì dùng **`@ConfigurationProperties`** (có kiểu, validate được); **`@Value`** chỉ hợp cho một giá trị lẻ.

## 1. Giá trị bị ghi đè, kiểm tra gì?

Gọi **`/actuator/env/my.prop`**: thấy giá trị cuối cùng và nó đến từ nguồn nào. Nguyên nhân hay gặp:

- **Biến môi trường** qua relaxed binding (khớp tên lỏng): `PAYMENT_TIMEOUT` ghi đè `payment.timeout`; trên Kubernetes hay gặp `SERVER_PORT`.
- **Profile** active khác dự kiến (`SPRING_PROFILES_ACTIVE`), hoặc `application-{profile}` ghi đè.
- **File ngoài**: ConfigMap mount thành `config/application.yml` cạnh jar.
- **Test**: `@TestPropertySource` hoặc `properties = ...` có ưu tiên cao.

## 2. `@Value` hay `@ConfigurationProperties`?

| Tiêu chí | `@Value("${x}")` | `@ConfigurationProperties("x")` |
|---|---|---|
| Kiểu | String, ép kiểu đơn giản, có SpEL | Record/class có kiểu, `Duration`, `DataSize`, list, map |
| Validate | Không | `@Validated` + `@NotNull`, `@Min` |
| Relaxed binding | Hạn chế | Đầy đủ |
| Gợi ý trong IDE | Không | Có, qua configuration processor |

## 3. Viết `@ConfigurationProperties` thế nào?

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

Đăng ký bằng `@ConfigurationPropertiesScan` hoặc `@EnableConfigurationProperties`. Thiếu giá trị bắt buộc thì **app lỗi ngay lúc khởi động**, thay vì lỗi muộn trên production.

## Tóm tắt

- Nhiều nguồn, nguồn ưu tiên cao thắng; file trong jar thấp nhất.
- Điều tra bằng `/actuator/env/<key>`.
- Hay bị ghi đè bởi biến môi trường và profile.
- Nhóm cấu hình: `@ConfigurationProperties` + `@Validated`.

## Câu hỏi nối tiếp

- **Secret để đâu?** Không trong file; lấy từ biến môi trường hoặc secret manager (Vault, AWS Secrets Manager).
- **Nạp nguồn cấu hình ngoài?** `spring.config.import`, và fail fast khi thiếu.
- **Đổi config lúc runtime?** `@RefreshScope` của Spring Cloud làm được, nhưng có chi phí và dễ gây trạng thái lẫn lộn.
- **Bẫy:** "File trong jar là nguồn sự thật." Nó có ưu tiên thấp nhất; mọi nguồn bên ngoài đều ghi đè được.
