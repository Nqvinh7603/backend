---
title: "Auto-configuration của Spring Boot hoạt động thế nào?"
level: mid
access: pro
order: 80
tags: [auto-configuration, conditional, spring-boot]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, custom-spring-boot-starter-auto-configuration, spring-boot-property-precedence-configurationproperties]
---

## Trả lời ngắn

`@EnableAutoConfiguration` nạp danh sách class trong `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` của mọi jar. Mỗi class là một `@AutoConfiguration` được bảo vệ bởi các điều kiện như `@ConditionalOnClass`, `@ConditionalOnMissingBean`, `@ConditionalOnProperty`. Auto-config được xử lý sau bean của bạn, nên nếu bạn tự khai báo bean cùng kiểu thì cấu hình mặc định lùi lại. Đó là nguyên tắc "mặc định hợp lý, nhưng bạn luôn ghi đè được".

## Giải thích sâu

Một auto-config điển hình:

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
@EnableConfigurationProperties(JdbcProperties.class)
public class JdbcTemplateAutoConfiguration {
    @Bean
    @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds, JdbcProperties props) { /* ... */ }
}
```

Các điều kiện hay gặp: classpath (`OnClass`), bean đã có hay chưa (`OnMissingBean`, `OnSingleCandidate`), property (`OnProperty`), loại ứng dụng (`OnWebApplication`). Thứ tự giữa các auto-config được khai báo bằng `before`/`after`.

Tình huống kinh điển: thêm `DataSource` thứ hai thì JPA auto-config "ngừng chạy". Lý do: bạn tự định nghĩa bean `DataSource` nên `DataSourceAutoConfiguration` lùi lại (`OnMissingBean`), và `HibernateJpaAutoConfiguration` yêu cầu `@ConditionalOnSingleCandidate(DataSource.class)` nên với hai ứng viên không `@Primary` nó không kích hoạt. Cách xử lý: đánh `@Primary` cho datasource chính để Boot vẫn cấu hình JPA cho nó, còn datasource thứ hai tự cấu hình `LocalContainerEntityManagerFactoryBean` và `TransactionManager` riêng với package entity riêng.

Để debug, chạy `--debug` hoặc gọi `/actuator/conditions` để xem từng điều kiện khớp hay không và lý do.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: Spring Boot 2.7 chuyển từ `spring.factories` sang file `AutoConfiguration.imports`; từ Boot 3 (và Boot 4) chỉ còn cách mới.
- Ý ghi điểm: auto-config dùng `proxyBeanMethods = false` và tham số method thay vì gọi chéo method.
- Hai `TransactionManager` thì phải chỉ rõ `@Transactional("secondaryTx")`, nếu không sẽ dùng nhầm cái mặc định.
- **Hiểu lầm thường gặp:** "auto-configuration là phép màu khó kiểm soát". Nó chỉ là `@Configuration` có điều kiện; report điều kiện cho biết chính xác vì sao mỗi bean được tạo.
