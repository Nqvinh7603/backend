---
title: "Auto-configuration của Spring Boot hoạt động thế nào?"
level: mid
access: pro
order: 260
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

Spring Boot đọc danh sách class trong `AutoConfiguration.imports` của mọi jar. Mỗi class chỉ tạo bean khi điều kiện khớp, và nhường bean bạn đã khai báo.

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

## 1. `JdbcTemplate` được tạo khi có thư viện và `DataSource`

Thêm `spring-boot-starter-jdbc`, khai URL của database là inject được `JdbcTemplate`, dù bạn chưa viết `@Bean` nào. Bean đó đến từ một class trong jar của Spring Boot, rút gọn như sau:

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
public class JdbcTemplateAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds) { return new JdbcTemplate(ds); }
}
```

`@ConditionalOnClass` hỏi thư viện có trên classpath không, `@ConditionalOnSingleCandidate` hỏi có chọn ra được đúng một `DataSource` không. Một số class khác dùng `@ConditionalOnProperty` để bật tắt bằng cấu hình.

## 2. Auto-config nhường bean bạn tự khai báo

Spring xử lý bean của ứng dụng trước, auto-config sau. Tới `@ConditionalOnMissingBean`, nó đã thấy bean của bạn và bỏ qua bean mặc định. `DataSource` cũng vậy, nên muốn thay thì chỉ cần khai báo, không phải tắt gì.

## 3. Hai `DataSource` không có `@Primary` làm JPA ngừng chạy

Auto-config của JPA cũng cần chọn ra đúng một `DataSource`. Có hai cái ngang hàng thì điều kiện không khớp và JPA không được cấu hình. Đánh `@Primary` cho database chính, cái thứ hai tự cấu hình riêng.

## Câu hỏi nối tiếp

- **`spring.factories` còn dùng không?** Từ Boot 3 không dùng để đăng ký auto-config nữa; vẫn dùng cho thứ khác như `EnvironmentPostProcessor`.
- **Xem vì sao bean được tạo?** `--debug` hoặc `/actuator/conditions`.
- **Bẫy:** Thiếu bean thì thêm `@Bean` ngay cho xong. Làm vậy dễ che mất lỗi thật, như thiếu thư viện; báo cáo `--debug` ghi rõ điều kiện nào không khớp.
