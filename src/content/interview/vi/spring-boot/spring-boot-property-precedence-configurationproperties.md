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
  wrong:
    - "File trong jar thuộc nhóm nguồn thấp nhất, bị file ngoài jar, biến môi trường và tham số dòng lệnh ghi đè."
    - "Spring không so sánh giá trị. Nó lấy giá trị từ nguồn có thứ tự ưu tiên cao nhất, lớn hay nhỏ không quan trọng."
    - "Biến môi trường là một property source của Spring, và relaxed binding đổi `APP_TIMEOUT` thành `app.timeout`."
---

## Trả lời ngắn

Spring Boot gộp nhiều **nguồn property** và **nguồn cao hơn thắng**; file trong jar **thấp nhất**. Nhóm cấu hình thì dùng **`@ConfigurationProperties`** (có kiểu, validate được); **`@Value`** chỉ cho giá trị lẻ.

```mermaid
flowchart TD
  A["Command line args<br/>cao nhất"] --> B["System property -D"]
  B --> C["Biến môi trường OS"]
  C --> D["application-prod.yml ngoài jar"]
  D --> E["application.yml ngoài jar"]
  E --> F["File trong jar<br/>thấp nhất"]
```




**3 ý phải nói:**

1. Biến môi trường thắng file trong jar.
2. Điều tra bằng `/actuator/env/<key>`.
3. Nhóm cấu hình dùng `@ConfigurationProperties`.

## 1. Giá trị bị ghi đè, kiểm tra gì?

Giống quy định công ty và lệnh của sếp: file trong jar là quy định chung, biến môi trường là lệnh riêng, lệnh riêng thắng.

Gọi **`/actuator/env/my.prop`** để thấy giá trị cuối và nguồn của nó. Hay gặp:

- **Biến môi trường**: `APP_TIMEOUT` ghi đè `app.timeout`.
- **Profile** đang bật khác dự kiến.
- **File cấu hình ngoài** mount cạnh jar (ConfigMap).

## 2. `@Value` hay `@ConfigurationProperties`?

| | `@Value("${x}")` | `@ConfigurationProperties("x")` |
|---|---|---|
| Kiểu | Đơn giản | Record có kiểu, `Duration`, list |
| Validate | Không | `@Validated` |
| Gợi ý trong IDE | Không | Có |

## 3. Viết `@ConfigurationProperties` thế nào?

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

Thiếu giá trị bắt buộc thì **app lỗi ngay lúc khởi động**, không đợi lỗi trên production.

## Câu hỏi nối tiếp

- **Secret để đâu?** Biến môi trường hoặc secret manager (Vault), không để trong file.
- **Đổi cấu hình lúc đang chạy?** `@RefreshScope` của Spring Cloud làm được nhưng dễ rối.
- **Bẫy:** "File trong jar là nguồn sự thật." Nó có ưu tiên thấp nhất.
