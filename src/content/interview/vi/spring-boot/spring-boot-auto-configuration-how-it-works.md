---
title: "Auto-configuration của Spring Boot hoạt động thế nào?"
level: mid
access: pro
order: 220
subtopic: boot-config
tags: [auto-configuration, conditional, spring-boot]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, custom-spring-boot-starter-auto-configuration, spring-boot-property-precedence-configurationproperties]
quiz:
  question: "App tự khai báo một bean `DataSource`. `DataSourceAutoConfiguration` có tạo thêm `DataSource` nữa không?"
  options:
    - "Có, và khởi động lỗi vì có hai bean cùng kiểu"
    - "Không: nó có `@ConditionalOnMissingBean` nên lùi lại"
    - "Có, auto-config luôn thắng vì chạy trước bean của bạn"
    - "Không, nhưng chỉ khi bạn tắt `@EnableAutoConfiguration`"
  answer: 1
  why: "Auto-config được đánh giá sau bean của ứng dụng và có điều kiện `@ConditionalOnMissingBean`. Nó không chạy trước bean của bạn; vì vậy mặc định luôn ghi đè được."
---

## Trả lời ngắn

`@EnableAutoConfiguration` nạp các class trong file **`AutoConfiguration.imports`** của mọi jar; mỗi class là `@AutoConfiguration` có **điều kiện**. Auto-config chạy **sau bean của bạn**, nên bạn khai báo bean cùng kiểu thì mặc định lùi lại.

```mermaid
flowchart TD
  S["@SpringBootApplication"] -->|"@EnableAutoConfiguration"| F["AutoConfiguration.imports<br/>của mọi jar"]
  F --> C["@ConditionalOnClass?"]
  C -->|"có thư viện"| M["@ConditionalOnMissingBean?"]
  M -->|"bạn chưa khai báo"| D["Tạo bean mặc định"]
  M -->|"bạn đã khai báo"| U["Dùng bean của bạn"]
```

**3 ý phải nói:**

1. Danh sách auto-config nằm trong **`AutoConfiguration.imports`**; mỗi cái là `@Configuration` **có điều kiện**.
2. Bean của bạn thắng nhờ **`@ConditionalOnMissingBean`**: "mặc định hợp lý, nhưng luôn ghi đè được".
3. Debug bằng **`--debug`** (condition evaluation report) hoặc **`/actuator/conditions`**.

## 1. Một auto-config trông thế nào?

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
@EnableConfigurationProperties(JdbcProperties.class)
public class JdbcTemplateAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds, JdbcProperties props) { /* ... */ }
}
```

File đăng ký: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`.

## 2. Các điều kiện hay gặp?

- **`@ConditionalOnClass`**: có class trên classpath.
- **`@ConditionalOnMissingBean`**: chưa có bean cùng kiểu.
- **`@ConditionalOnSingleCandidate`**: có đúng một ứng viên (hoặc một `@Primary`).
- **`@ConditionalOnProperty`**: property bật.
- **`@ConditionalOnWebApplication`**: là web app.

Thứ tự giữa các auto-config khai báo bằng `before`/`after`.

## 3. Thêm DataSource thứ hai, vì sao JPA "ngừng chạy"?

1. Bạn tự khai báo `DataSource`, nên `DataSourceAutoConfiguration` lùi lại.
2. `HibernateJpaAutoConfiguration` cần `@ConditionalOnSingleCandidate(DataSource.class)`.
3. Hai ứng viên, không cái nào `@Primary`: điều kiện không khớp, JPA không được cấu hình.

**Sửa**: đánh `@Primary` cho datasource chính; datasource thứ hai tự cấu hình `LocalContainerEntityManagerFactoryBean` và `TransactionManager` riêng, package entity riêng.

## 4. Debug thế nào?

Chạy với `--debug`, hoặc gọi `/actuator/conditions`: thấy từng điều kiện khớp hay không và lý do.

## Câu hỏi nối tiếp

- **`spring.factories` còn dùng không?** Boot 2.7 chuyển sang `AutoConfiguration.imports`; từ Boot 3 (và Boot 4) chỉ còn cách mới.
- **Hai `TransactionManager` thì sao?** Chỉ rõ `@Transactional("secondaryTx")`, nếu không sẽ dùng nhầm cái mặc định.
- **Vì sao auto-config dùng `proxyBeanMethods = false`?** Nhẹ hơn, khởi động nhanh hơn; dependency truyền qua tham số method thay vì gọi chéo method.
- **Bẫy:** "Auto-configuration là phép màu khó kiểm soát." Nó chỉ là `@Configuration` có điều kiện; report điều kiện nói rõ vì sao mỗi bean được tạo.

::::deep[Spring Boot 4 chia nhỏ module autoconfigure]
Spring Boot 4 tách khối `spring-boot-autoconfigure` lớn thành nhiều module nhỏ theo công nghệ (ví dụ phần JDBC nằm trong `spring-boot-jdbc`), nên một số auto-config đổi package. Cơ chế không đổi: vẫn là file `AutoConfiguration.imports` và các điều kiện. Ai `exclude` auto-config theo tên class đầy đủ cần kiểm tra lại tên khi nâng cấp.
::::
