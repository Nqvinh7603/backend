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
  why: "Auto-config được đánh giá sau bean của ứng dụng và có điều kiện `@ConditionalOnMissingBean`. Nó không chạy trước bean của bạn; vì vậy mặc định luôn override được."
  wrong:
    - "Không có bean thứ hai: thấy đã có `DataSource`, auto-config bỏ qua phần tạo bean của nó."
    - "Auto-config được xử lý sau bean của ứng dụng, nhờ vậy nó thấy bean của bạn và lùi lại."
    - "Không cần tắt gì: điều kiện tự lùi lại. Tắt `@EnableAutoConfiguration` thì mất luôn mọi auto-config khác."
---

## Trả lời ngắn

`@EnableAutoConfiguration` nạp các class trong file **`AutoConfiguration.imports`** của mọi jar; mỗi class chỉ tạo bean **khi điều kiện khớp**. Nó chạy **sau bean của bạn**, nên bạn tự khai báo bean thì nó **lùi lại**.

```mermaid
flowchart TD
  S["@SpringBootApplication"] -->|"@EnableAutoConfiguration"| F["AutoConfiguration.imports<br/>của mọi jar"]
  F --> C["@ConditionalOnClass?"]
  C -->|"có thư viện"| M["@ConditionalOnMissingBean?"]
  M -->|"bạn chưa khai báo"| D["Tạo bean mặc định"]
  M -->|"bạn đã khai báo"| U["Dùng bean của bạn"]
```




**3 ý phải nói:**

1. Danh sách nằm trong `AutoConfiguration.imports`.
2. Bean của bạn thắng nhờ `@ConditionalOnMissingBean`.
3. Debug bằng `--debug`.

## 1. Một auto-config trông thế nào?

Giống phòng khách sạn có sẵn đồ dùng: bạn mang theo bàn chải riêng thì khách sạn không đặt thêm.

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
public class JdbcTemplateAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds) { return new JdbcTemplate(ds); }
}
```

## 2. Các điều kiện hay gặp?

- **`@ConditionalOnClass`**: có class trên classpath.
- **`@ConditionalOnMissingBean`**: chưa có bean cùng kiểu.
- **`@ConditionalOnSingleCandidate`**: có đúng một ứng viên.
- **`@ConditionalOnProperty`**: property được bật.

## 3. Thêm DataSource thứ hai, vì sao JPA ngừng chạy?

JPA cần **đúng một** `DataSource`. Có hai mà không cái nào `@Primary` thì điều kiện không khớp, JPA không được cấu hình. **Sửa**: đánh `@Primary` cho datasource chính, cái thứ hai tự cấu hình riêng.

## Câu hỏi nối tiếp

- **`spring.factories` còn dùng không?** Để đăng ký auto-config thì không, từ Boot 3 chỉ còn `AutoConfiguration.imports`; nó vẫn dùng cho thứ khác như `EnvironmentPostProcessor`.
- **Xem vì sao bean được tạo?** `--debug` hoặc `/actuator/conditions`.
- **Bẫy:** "Auto-config là phép màu khó kiểm soát." Nó chỉ là `@Configuration` có điều kiện.
