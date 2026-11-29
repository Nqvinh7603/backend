---
title: "@Component, @Service, @Repository và @Bean khác nhau thế nào? @Configuration khác gì @Component?"
level: junior
access: free
order: 120
subtopic: ioc-beans
tags: [bean, annotation, configuration]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-multiple-beans-qualifier-primary]
---

## Trả lời ngắn

**`@Service`, `@Repository`, `@Controller`** đều là `@Component` gắn thêm vai trò; component scan tự tạo bean từ class đó. **`@Bean`** đặt trên method, dùng khi không sửa được class (thư viện ngoài) hoặc cần logic khởi tạo riêng. **`@Configuration`** khác `@Component` ở chỗ được **CGLIB proxy**, nên gọi chéo giữa các method `@Bean` vẫn trả đúng singleton.

## 1. Khi nào dùng annotation trên class, khi nào `@Bean`?

| Cách | Đặt ở đâu | Dùng khi |
|---|---|---|
| `@Component`/`@Service`/`@Repository` | Trên class | Class của bạn, khởi tạo đơn giản |
| `@Bean` | Trên method | Class bên ngoài (`ObjectMapper`, `RestClient`), cần tham số cấu hình, chọn implementation theo điều kiện |

## 2. `@Repository` có gì hơn?

Nó bật việc **dịch exception** của tầng persistence sang `DataAccessException` của Spring (qua `PersistenceExceptionTranslationPostProcessor`). Repository của Spring Data JPA đã có sẵn việc này.

## 3. Vì sao `@Configuration` khác `@Component`?

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); }  // trả bean singleton có sẵn
}
```

Class bị CGLIB tạo subclass, nên lời gọi `dataSource()` bị chặn và trả bean đã có. Đổi sang `@Component` (chế độ **lite**) thì `dataSource()` là lời gọi Java thường: **tạo thêm pool thứ hai**, ngoài sự quản lý của container.

## 4. Lite mode viết thế nào cho đúng?

Inject qua **tham số method**:

```java
@Bean JdbcTemplate jdbc(DataSource ds) { return new JdbcTemplate(ds); }   // đúng singleton
```

Auto-config của Spring Boot dùng `@Configuration(proxyBeanMethods = false)` theo cách này: khởi động nhanh hơn, hợp với native image.

## 5. Có những cách nào để đăng ký bean?

| Cách | Dùng khi |
|---|---|
| Stereotype + component scan | Class của bạn, cách phổ biến nhất |
| `@Bean` trong `@Configuration` | Class thư viện, cần logic khởi tạo |
| `@Import(X.class)` | Kéo cấu hình hoặc class nằm ngoài package được quét |
| `BeanRegistrar` (Spring Framework 7) | Đăng ký bằng code theo vòng lặp hay điều kiện, chạy được với AOT/native image |
| XML `<bean>` | Dự án cũ; không dùng cho code mới |

Spring Boot còn thêm bean qua **auto-configuration**, chỉ khi bạn chưa tự khai báo (`@ConditionalOnMissingBean`).

## Tóm tắt

- `@Service`/`@Repository`/`@Controller` là `@Component` có vai trò.
- `@Repository` dịch exception sang `DataAccessException`.
- `@Bean` cho class bên ngoài hoặc khởi tạo tuỳ biến.
- `@Configuration` được proxy để giữ singleton khi gọi chéo method.
- Ngoài scan và `@Bean` còn `@Import`, `BeanRegistrar` (Spring 7) và XML cũ.

## Câu hỏi nối tiếp

- **Class `@Configuration` để `final` được không?** Không, CGLIB cần tạo subclass (trừ khi `proxyBeanMethods = false`).
- **`proxyBeanMethods = false` dùng khi nào?** Khi các method `@Bean` không gọi chéo nhau; inject qua tham số.
- **Có cần `@Repository` trên interface Spring Data?** Không, Spring Data tự đăng ký và đã có dịch exception.
- **Bẫy:** "`@Service` có thêm tính năng transaction." Không. `@Service` chỉ là nhãn ngữ nghĩa; transaction đến từ `@Transactional`.
