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
  wrong:
    - "Điều đó chỉ đúng ở lite mode (`@Component`). Trong `@Configuration`, proxy chặn lời gọi và trả bean đã có."
    - "`@Lazy` chỉ hoãn thời điểm tạo bean. Số instance là một nhờ proxy của `@Configuration`, có `@Lazy` hay không cũng vậy."
    - "Gọi chéo method `@Bean` trong `@Configuration` là cách nối bean được Spring hỗ trợ, không gây lỗi."
---

## Trả lời ngắn

**`@Service`, `@Repository`, `@Controller`** là `@Component` có vai trò, scan tự tạo bean. **`@Bean`** đặt trên method, cho class không sửa được. **`@Configuration`** được **proxy CGLIB** nên gọi chéo method `@Bean` vẫn ra một object.

```mermaid
flowchart TD
  Q["Class là của bạn?"] -->|"có, sửa được"| S["@Service, @Repository...<br/>scan tự tạo"]
  Q -->|"thư viện ngoài"| B["@Bean trong<br/>@Configuration"]
  B -->|"gọi chéo method @Bean"| P["CGLIB proxy<br/>giữ singleton"]
```




**3 ý phải nói:**

1. Stereotype đặt trên class, `@Bean` trên method.
2. `@Repository` dịch lỗi DB sang `DataAccessException`.
3. `@Configuration` giữ singleton khi gọi chéo.

## 1. Khi nào dùng cái nào?

Giống đăng ký nhân viên: nhân viên của mình thì ghi danh luôn (stereotype), người thuê ngoài thì phải làm hợp đồng riêng (`@Bean`).

| Cách | Dùng khi |
|---|---|
| `@Component`/`@Service`/`@Repository` | Class của bạn, khởi tạo đơn giản |
| `@Bean` | Class bên ngoài (`ObjectMapper`, `RestClient`), cần cấu hình |

## 2. Vì sao `@Configuration` khác `@Component`?

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); } // trả bean có sẵn
}
```

CGLIB chặn lời gọi `dataSource()` và trả bean đã có. Đổi sang `@Component` thì đây là lời gọi Java thường: **tạo thêm pool thứ hai**.

## 3. Viết an toàn trong mọi trường hợp?

Inject qua **tham số method**: `@Bean JdbcTemplate jdbc(DataSource ds)`. Auto-config của Boot dùng `proxyBeanMethods = false` theo cách này, khởi động nhanh hơn.

## Câu hỏi nối tiếp

- **Class `@Configuration` để `final` được không?** Không, CGLIB cần tạo subclass.
- **Interface Spring Data có cần `@Repository`?** Không, đã có sẵn.
- **Bẫy:** "`@Service` có thêm tính năng transaction." Không; transaction đến từ `@Transactional`.
