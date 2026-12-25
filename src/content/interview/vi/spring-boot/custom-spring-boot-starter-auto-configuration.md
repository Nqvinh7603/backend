---
title: "Đóng gói một thư viện nội bộ dùng chung cho nhiều service thành Spring Boot starter thế nào?"
level: senior
access: pro_only
order: 260
subtopic: boot-config
tier: extended
tags: [auto-configuration, starter, library]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, springbootapplication-and-starters, spring-boot-property-precedence-configurationproperties]
quiz:
  question: "Starter nội bộ tạo bean `AuditClient` trong auto-configuration. Một service dùng starter muốn khai báo `AuditClient` của riêng mình. Starter cần làm gì?"
  options:
    - "Đánh `@ConditionalOnMissingBean` lên bean để bean của service thắng"
    - "Đánh `@Primary` lên bean trong starter để Spring luôn chọn nó"
    - "Đặt starter vào package con của service để component scan nhặt"
    - "Không cần gì: Spring tự override bean cùng tên theo thứ tự nạp"
  answer: 0
  why: "Auto-config chạy sau bean của ứng dụng; `@ConditionalOnMissingBean` làm bean mặc định lùi lại khi service đã có. `@Primary` thì ngược lại, ép service dùng bean của starter."
  wrong:
    - "`@Primary` làm bean của starter thắng khi có hai bean, tức là ép service dùng bean mặc định, ngược với điều cần."
    - "Starter là jar riêng, nạp qua `AutoConfiguration.imports` chứ không qua component scan. Được scan cũng không giúp bean của service thắng."
    - "Spring Boot mặc định tắt bean overriding: hai bean trùng tên làm khởi động lỗi, còn khác tên thì thành hai bean cùng kiểu."
---

## Trả lời ngắn

Tách **module autoconfigure** (code) và **module starter** (chỉ là pom), đăng ký trong **`AutoConfiguration.imports`**. Mọi bean bọc **`@ConditionalOnMissingBean`** để service vẫn override được.

```mermaid
flowchart TD
  S["Service thêm starter"] --> P["Starter: chỉ pom"]
  P --> A["Module autoconfigure"]
  A -->|"AutoConfiguration.imports"| C["@AutoConfiguration"]
  C -->|"service chưa có bean"| B["Bean mặc định"]
  C -->|"service tự khai báo"| O["Dùng bean của service"]
```




**3 ý phải nói:**

1. Hai module: autoconfigure và starter.
2. Đăng ký qua file imports, không qua scan.
3. Bean nào cũng `@ConditionalOnMissingBean`.

## 1. Cấu trúc module ra sao?

Giống bộ đồ nghề cho mượn: hộp (starter) chỉ ghi "bên trong có gì", còn cách lắp ráp nằm ở tờ hướng dẫn (autoconfigure).

- **`acme-audit-spring-boot-autoconfigure`**: code cấu hình, properties, điều kiện.
- **`acme-audit-spring-boot-starter`**: pom rỗng, chỉ khai báo dependency.
- **Đăng ký**: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`.

Không dựa vào component scan: package của thư viện không nằm dưới package của app.

## 2. Một auto-configuration trông thế nào?

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties p) { return new AuditClient(p.url()); }
}
```

## 3. Test thế nào?

Dùng **`ApplicationContextRunner`**: kiểm từng nhánh điều kiện mà không khởi động app thật.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));
```

## Câu hỏi nối tiếp

- **Đặt tên thế nào?** Bên ngoài dùng `xyz-spring-boot-starter`; `spring-boot-starter-*` dành cho Spring.
- **Thư viện tuỳ chọn?** Để `optional`, kèm `@ConditionalOnClass`.
- **Bẫy:** "Có `@Configuration` trong jar là service tự nhận." Không có file imports thì Boot không nạp.
