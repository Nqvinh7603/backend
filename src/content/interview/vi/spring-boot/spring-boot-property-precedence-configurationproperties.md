---
title: "Property trong application.properties bị ghi đè bởi giá trị khác thì kiểm tra gì? Nên dùng @Value hay @ConfigurationProperties?"
level: mid
access: pro
order: 280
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

Spring Boot gộp nhiều nguồn property, nguồn ưu tiên cao hơn thắng, file trong jar thấp nhất. Một nhóm cấu hình thì dùng `@ConfigurationProperties`; `@Value` hợp với một giá trị lẻ.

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

## 1. Tìm nguồn đang ghi đè `app.timeout`

File `application.yml` ghi `app.timeout=5s`, deploy xong app vẫn chờ 30 giây. Mở `/actuator/env/app.timeout`, response cho biết giá trị đang dùng đến từ nguồn nào. Endpoint này phải được expose, và từ Boot 3 giá trị bị che thành `******` nếu chưa chỉnh `show-values`, nhưng tên nguồn vẫn hiện.

Thường là một trong ba nguồn sau:

- Biến môi trường `APP_TIMEOUT`, được Spring hiểu là `app.timeout` (relaxed binding).
- File của một profile đang bật ngoài ý muốn.
- File cấu hình đặt ngoài jar, ví dụ mount từ ConfigMap.

## 2. Gom nhóm cấu hình bằng `@ConfigurationProperties`

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

Ba giá trị `payment.*` nằm chung một record có kiểu rõ ràng, `timeout: 5s` tự thành `Duration`. Thiếu `baseUrl` thì app dừng ngay lúc khởi động. Riêng `timeout` không có ràng buộc nên thiếu sẽ là `null`; bắt buộc thì thêm `@NotNull`. Record cần được đăng ký bằng `@ConfigurationPropertiesScan` hoặc `@EnableConfigurationProperties`.

## 3. `@Value` hợp với một giá trị dùng ở một chỗ

`@Value("${app.name}")` viết nhanh, nhưng không validate được, và cùng một key dễ bị chép ra nhiều class. Khi có từ hai key cùng tiền tố, nên chuyển sang `@ConfigurationProperties`.

## Câu hỏi nối tiếp

- **Secret để đâu?** Biến môi trường hoặc secret manager (Vault), đừng commit vào file cấu hình.
- **Đổi cấu hình lúc đang chạy?** `@RefreshScope` của Spring Cloud làm được, nhưng khó theo dõi hơn restart.
- **Bẫy:** Sửa file trong jar rồi tin là prod đã đổi. File đó có ưu tiên thấp nhất, chỉ cần một biến môi trường cũ còn sót là giá trị mới không được dùng.
