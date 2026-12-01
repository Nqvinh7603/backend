---
title: "Đóng gói một thư viện nội bộ dùng chung cho nhiều service thành Spring Boot starter thế nào?"
level: senior
access: pro
order: 250
subtopic: boot-config
tags: [auto-configuration, starter, library]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, springbootapplication-and-starters, spring-boot-property-precedence-configurationproperties]
quiz:
  question: "Starter nội bộ tạo bean `AuditClient` trong auto-configuration. Một service dùng starter muốn khai báo `AuditClient` của riêng mình. Starter cần làm gì?"
  options:
    - "Đánh `@ConditionalOnMissingBean` lên bean để bean của service thắng"
    - "Đánh `@Primary` lên bean trong starter để Spring luôn chọn nó"
    - "Đặt starter vào package con của service để component scan nhặt"
    - "Không cần gì: Spring tự ghi đè bean cùng tên theo thứ tự nạp"
  answer: 0
  why: "Auto-config chạy sau bean của ứng dụng; `@ConditionalOnMissingBean` làm bean mặc định lùi lại khi service đã có. `@Primary` thì ngược lại, ép service dùng bean của starter."
---

## Trả lời ngắn

Tách **module autoconfigure** (code) và **module starter** (chỉ là pom), đăng ký class trong **`AutoConfiguration.imports`**. Mọi bean bọc **`@ConditionalOnMissingBean`** để service dùng vẫn ghi đè được.

```mermaid
flowchart TD
  S["Service thêm starter"] --> P["Starter: chỉ pom"]
  P --> A["Module autoconfigure"]
  A -->|"AutoConfiguration.imports"| C["@AutoConfiguration"]
  C -->|"service chưa có bean"| B["Bean mặc định"]
  C -->|"service tự khai báo"| O["Dùng bean của service"]
```

**3 ý phải nói:**

1. **Hai module**: autoconfigure chứa `@AutoConfiguration` và `@ConfigurationProperties`; starter chỉ là pom kéo autoconfigure cùng thư viện.
2. Đăng ký trong **`AutoConfiguration.imports`**, không dựa vào component scan.
3. Mọi bean **`@ConditionalOnMissingBean`**, có công tắc `@ConditionalOnProperty` (`enabled`); test bằng **`ApplicationContextRunner`**.

## 1. Cấu trúc module ra sao?

- **`acme-audit-spring-boot-autoconfigure`**: code cấu hình, properties, điều kiện.
- **`acme-audit-spring-boot-starter`**: pom rỗng, chỉ khai báo dependency.
- **Đăng ký**: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, mỗi dòng một tên class.

Không dựa vào component scan: package của thư viện không nằm dưới package của app nên sẽ không bao giờ được quét.

## 2. Một auto-configuration trông thế nào?

```java
@AutoConfiguration
@ConditionalOnClass(RestClient.class)
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties p, RestClient.Builder b) {
        return new AuditClient(b.baseUrl(p.url()).build(), p.timeout());
    }
}
```

## 3. Starter tốt khác starter gây khó chịu ở đâu?

- **Ghi đè được**: bean nào cũng `@ConditionalOnMissingBean`, không ép `@Primary`.
- **Dependency tối thiểu**: thư viện tuỳ chọn để `optional`, kèm `@ConditionalOnClass`.
- **Không quét rộng**: không `@ComponentScan` hay `@EnableJpaRepositories` lan sang app.
- **Có metadata**: `spring-boot-configuration-processor` cho IDE gợi ý property.

## 4. Test thế nào?

Dùng **`ApplicationContextRunner`**: kiểm từng nhánh điều kiện mà không khởi động app thật.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));  // pass
```

## Câu hỏi nối tiếp

- **Đặt tên thế nào?** Bên thứ ba dùng `xyz-spring-boot-starter`; `spring-boot-starter-*` dành cho chính Spring.
- **Thêm metric/health mà không bắt app cài Actuator?** Bọc phần đó bằng `@ConditionalOnClass` trỏ tới class của Actuator.
- **Quản lý version?** BOM nội bộ, đi theo dòng Spring Boot (starter 4.x cho Boot 4.x).
- **Bẫy:** "Cứ có `@Configuration` trong jar là service tự nhận." Không có file imports và không nằm trong scan path thì Boot không bao giờ nạp.

::::deep[Chi phí của thư viện dùng chung]
Thư viện dùng chung kéo theo coupling: mọi service bị khoá vào version của nó và phải nâng cấp cùng nhau. Giữ API nhỏ, ít dependency bắc cầu, và tôn trọng quyết định của app (ghi đè được, tắt được). Đó là điểm phân biệt người từng bảo trì starter thật với người chỉ biết cú pháp.
::::
