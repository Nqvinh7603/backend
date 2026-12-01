---
title: "@Component, @Service, @Repository và @Bean khác nhau thế nào? @Configuration khác gì @Component?"
level: junior
access: free
order: 120
subtopic: ioc-beans
tags: [bean, annotation, configuration]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-multiple-beans-qualifier-primary]
quiz:
  question: "Trong class `@Configuration`, hai method `@Bean` là `a()` và `b()` cùng gọi `common()` (cũng là `@Bean`). Có bao nhiêu instance `common`?"
  options:
    - "Hai, vì mỗi lời gọi Java là một lần `new`"
    - "Một: proxy CGLIB của `@Configuration` trả bean có sẵn"
    - "Một, nhưng chỉ khi `common()` được đánh `@Lazy`"
    - "Khởi động lỗi vì gọi chéo method `@Bean` bị cấm"
  answer: 1
  why: "`@Configuration` được CGLIB proxy chặn lời gọi chéo và trả singleton trong context. Chỉ khi là `@Component` (lite mode) thì mới thành hai instance."
---

## Trả lời ngắn

**`@Service`, `@Repository`, `@Controller`** là `@Component` có vai trò, scan tự tạo bean. **`@Bean`** đặt trên method, cho class không sửa được hoặc cần khởi tạo riêng; **`@Configuration`** được **CGLIB proxy** nên gọi chéo method `@Bean` vẫn đúng singleton.

```mermaid
flowchart TD
  Q["Class là của bạn?"] -->|"có, sửa được"| S["@Service, @Repository...<br/>scan tự tạo"]
  Q -->|"thư viện ngoài"| B["@Bean trong<br/>@Configuration"]
  B -->|"gọi chéo method @Bean"| P["CGLIB proxy<br/>giữ singleton"]
```

**3 ý phải nói:**

1. **`@Service`/`@Repository`/`@Controller`** là `@Component` có vai trò; `@Repository` dịch exception sang **`DataAccessException`**.
2. **`@Bean`** cho class bên ngoài hoặc khởi tạo tuỳ biến.
3. **`@Configuration`** được proxy để **giữ singleton khi gọi chéo method**; `@Component` chứa `@Bean` là lite mode, không có proxy.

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

## Câu hỏi nối tiếp

- **Class `@Configuration` để `final` được không?** Không, CGLIB cần tạo subclass (trừ khi `proxyBeanMethods = false`).
- **`proxyBeanMethods = false` dùng khi nào?** Khi các method `@Bean` không gọi chéo nhau; inject qua tham số.
- **Có cần `@Repository` trên interface Spring Data?** Không, Spring Data tự đăng ký và đã có dịch exception.
- **Bẫy:** "`@Service` có thêm tính năng transaction." Không. `@Service` chỉ là nhãn ngữ nghĩa; transaction đến từ `@Transactional`.
