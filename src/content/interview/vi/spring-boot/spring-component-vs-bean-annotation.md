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
  why: "`@Configuration` được CGLIB proxy chặn lời gọi chéo và trả singleton trong context. Nếu là `@Component` (lite mode) thì thành ba: một cho container, một cho mỗi lời gọi."
  wrong:
    - "Mỗi lời gọi là một lần `new` chỉ đúng ở lite mode (`@Component`). Trong `@Configuration`, proxy chặn lời gọi và trả bean đã có."
    - "`@Lazy` chỉ hoãn thời điểm tạo bean. Số instance là một nhờ proxy của `@Configuration`, có `@Lazy` hay không cũng vậy."
    - "Gọi chéo method `@Bean` trong `@Configuration` là cách nối bean được Spring hỗ trợ, không gây lỗi."
---

## Trả lời ngắn

`@Service`, `@Repository`, `@Controller` là `@Component` có vai trò, đặt lên class của bạn. `@Bean` đặt lên method, cho class thư viện. `@Configuration` có proxy CGLIB nên method `@Bean` gọi nhau vẫn ra một object.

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

## 1. `@Service` cho class của mình, `@Bean` cho class thư viện

`RestClient` nằm trong jar của Spring, bạn không sửa được source để thêm `@Service`. Vì vậy phải viết một method tạo ra nó, cấu hình base URL, timeout rồi trả về, và đánh `@Bean` lên method đó.

Với `OrderService` của mình thì đặt `@Service` lên class là đủ. Ba stereotype đều được scan như `@Component`. Riêng `@Repository` còn giúp Spring đổi lỗi của JDBC hay JPA thành `DataAccessException`.

## 2. `@Configuration` chặn lời gọi giữa các method `@Bean`

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); } // trả bean có sẵn
}
```

Nhìn code thì có vẻ `dataSource()` chạy hai lần. Thực tế Spring tạo class con của `AppConfig` bằng CGLIB, chặn lời gọi trong `jdbc()` và trả bean đã có. Đổi `@Configuration` thành `@Component` thì không còn proxy, `jdbc()` tạo thêm một connection pool thứ hai.

## 3. Nhận dependency qua tham số của method `@Bean`

Viết `@Bean JdbcTemplate jdbc(DataSource ds)` thì Spring tự truyền bean vào, có proxy hay không cũng đúng. Auto-configuration của Boot viết theo cách này và đặt `proxyBeanMethods = false` để khởi động nhanh hơn.

## Câu hỏi nối tiếp

- **Class `@Configuration` để `final` được không?** Không, vì CGLIB cần tạo class con. Đặt `proxyBeanMethods = false` thì được.
- **Interface Spring Data có cần `@Repository`?** Không, Spring Data tự tạo bean và tự dịch lỗi.
- **Bẫy:** `@Service` không mở transaction. Method ghi hai bảng mà thiếu `@Transactional` thì lỗi ở bảng thứ hai vẫn để lại dữ liệu ở bảng thứ nhất.
