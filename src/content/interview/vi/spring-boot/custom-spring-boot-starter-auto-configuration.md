---
title: "Đóng gói một thư viện nội bộ dùng chung cho nhiều service thành Spring Boot starter thế nào?"
level: senior
access: pro_only
order: 310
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

Tách hai module: autoconfigure chứa code cấu hình, starter chỉ là pom. Đăng ký class cấu hình trong `AutoConfiguration.imports`, và gắn `@ConditionalOnMissingBean` cho các bean để service vẫn thay được bằng bean của mình.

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

## 1. Module starter, module autoconfigure và file imports

Service chỉ thêm đúng một dependency là `acme-audit-spring-boot-starter`. Module này không có class nào, pom của nó kéo về thư viện audit cùng `acme-audit-spring-boot-autoconfigure`, nơi chứa code cấu hình, properties và các điều kiện.

Component scan không thấy được các class đó, vì package của thư viện nằm ngoài package của service. Boot tìm chúng qua file sau trong jar autoconfigure, mỗi dòng ghi tên đầy đủ của một class:

`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`

## 2. `@ConditionalOnMissingBean` cho service thay bean mặc định

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties p) { return new AuditClient(p.url()); }
}
```

Auto-configuration được xét sau các bean của service. Service đã khai `AuditClient` thì method trên bị bỏ qua, chưa khai thì nhận bean mặc định. Đặt `acme.audit.enabled=false` thì cả class cấu hình không được nạp.

## 3. Test từng điều kiện bằng `ApplicationContextRunner`

Test dưới đây tắt starter bằng property rồi kiểm rằng không có bean `AuditClient` nào được tạo. Nó chỉ dựng một context nhỏ, không khởi động cả ứng dụng.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));
```

Nên có thêm một test cho trường hợp service tự khai `AuditClient`.

## Câu hỏi nối tiếp

- **Đặt tên starter thế nào?** Dùng `xyz-spring-boot-starter`; dạng `spring-boot-starter-*` dành cho Spring.
- **Thư viện tuỳ chọn thì sao?** Khai `optional` trong pom, kèm `@ConditionalOnClass` để chỉ tạo bean khi có thư viện.
- **Bẫy:** Quên file imports thì Boot bỏ qua class cấu hình mà không báo gì. Service chỉ lỗi khi có chỗ cần inject `AuditClient`.
