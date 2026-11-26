---
title: "Đóng gói một thư viện nội bộ dùng chung cho nhiều service thành Spring Boot starter thế nào?"
level: senior
access: pro
order: 100
tags: [auto-configuration, starter, library]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, springbootapplication-and-starters, spring-boot-property-precedence-configurationproperties]
---

## Trả lời ngắn

Tách hai module: `acme-xyz-spring-boot-autoconfigure` chứa class `@AutoConfiguration` và `@ConfigurationProperties`, còn `acme-xyz-spring-boot-starter` chỉ là pom kéo autoconfigure cùng thư viện cần thiết. Đăng ký class trong `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, bảo vệ mọi bean bằng `@ConditionalOnMissingBean` để service dùng vẫn ghi đè được, và có công tắc `@ConditionalOnProperty` để tắt. Không dựa vào component scan, vì package của thư viện không nằm dưới package của app.

## Giải thích sâu

```java
@AutoConfiguration
@ConditionalOnClass(RestClient.class)
@ConditionalOnProperty(prefix = "acme.audit", name = "enabled", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean
    @ConditionalOnMissingBean
    AuditClient auditClient(AuditProperties props, RestClient.Builder builder) {
        return new AuditClient(builder.baseUrl(props.url()).build(), props.timeout());
    }
}
```

Những điểm phân biệt một starter tốt với một starter gây khó chịu:

- **Ghi đè được:** mọi bean có `@ConditionalOnMissingBean`; không ép `@Primary`.
- **Dependency tối thiểu:** thư viện tuỳ chọn khai báo `optional`, kết hợp `@ConditionalOnClass` để chỉ bật khi app có thư viện đó.
- **Không quét package:** không đặt `@ComponentScan` hay `@EnableJpaRepositories` rộng làm ảnh hưởng app.
- **Metadata:** thêm `spring-boot-configuration-processor` để IDE gợi ý property.
- **Test:** dùng `ApplicationContextRunner` để kiểm tra từng nhánh điều kiện mà không khởi động app thật.

```java
new ApplicationContextRunner()
    .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class))
    .withPropertyValues("acme.audit.enabled=false")
    .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditClient.class));
```

Về version, quản lý bằng BOM nội bộ và tương thích theo dòng Spring Boot (ví dụ starter 3.x chỉ cho Boot 3.x).

## Mẹo trả lời / Câu hỏi nối tiếp

- Đặt tên: starter bên thứ ba dùng `xyz-spring-boot-starter`, tên `spring-boot-starter-*` dành cho chính Spring.
- Nối tiếp: làm sao để thư viện thêm metric/health mà không bắt buộc Actuator? `@ConditionalOnClass` cho class của Actuator.
- Ý ghi điểm Senior: nói về chi phí của thư viện dùng chung (khoá version, coupling) và giữ API nhỏ.
- **Hiểu lầm thường gặp:** "chỉ cần `@Configuration` trong jar là service tự nhận". Không có file imports và không nằm trong scan path thì Boot không bao giờ nạp nó.
