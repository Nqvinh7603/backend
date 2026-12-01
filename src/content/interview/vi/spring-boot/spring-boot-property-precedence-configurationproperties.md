---
title: "Property trong application.properties bị ghi đè bởi giá trị khác thì kiểm tra gì? Nên dùng @Value hay @ConfigurationProperties?"
level: mid
access: pro
order: 230
subtopic: boot-config
tags: [configuration, properties, profiles]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "`application.yml` trong jar đặt `app.timeout=5s`, nhưng app chạy với 30s. Container có biến môi trường `APP_TIMEOUT=30s`. Vì sao?"
  options:
    - "File trong jar luôn thắng, nên 30s phải đến từ chỗ khác"
    - "Spring lấy giá trị lớn nhất trong các nguồn"
    - "Biến môi trường chỉ đọc được qua `System.getenv`, không vào property"
    - "Biến môi trường là nguồn cao hơn file trong jar nên ghi đè"
  answer: 3
  why: "Spring Boot gộp nhiều nguồn và nguồn cao thắng; file trong jar thấp nhất. `APP_TIMEOUT` được relaxed binding map sang `app.timeout`; kiểm bằng `/actuator/env/app.timeout`."
---

## Trả lời ngắn

Spring Boot gộp nhiều **nguồn property** và **nguồn cao hơn thắng**; file trong jar thấp nhất. Nhóm cấu hình thì dùng **`@ConfigurationProperties`** (có kiểu, validate được); **`@Value`** chỉ cho một giá trị lẻ.

```mermaid
flowchart TD
  A["Command line args<br/>cao nhất"] --> B["System property -D"]
  B --> C["Biến môi trường OS"]
  C --> D["application-prod.yml ngoài jar"]
  D --> E["application.yml ngoài jar"]
  E --> F["File trong jar<br/>thấp nhất"]
```

**3 ý phải nói:**

1. Nhiều nguồn, **nguồn cao thắng**: command line > `-D` > biến môi trường > file ngoài jar > file trong jar (profile thắng file thường cùng chỗ).
2. Điều tra bằng **`/actuator/env/<key>`**; thủ phạm hay gặp là **biến môi trường** và **profile**.
3. Nhóm cấu hình: **`@ConfigurationProperties` + `@Validated`**; `@Value` chỉ cho giá trị lẻ.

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

## Câu hỏi nối tiếp

- **Secret để đâu?** Không trong file; lấy từ biến môi trường hoặc secret manager (Vault, AWS Secrets Manager).
- **Nạp nguồn cấu hình ngoài?** `spring.config.import`, và fail fast khi thiếu.
- **Đổi config lúc runtime?** `@RefreshScope` của Spring Cloud làm được, nhưng có chi phí và dễ gây trạng thái lẫn lộn.
- **Bẫy:** "File trong jar là nguồn sự thật." Nó có ưu tiên thấp nhất; mọi nguồn bên ngoài đều ghi đè được.
