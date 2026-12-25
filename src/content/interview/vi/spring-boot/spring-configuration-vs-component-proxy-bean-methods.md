---
title: "@Bean trong @Configuration khác gì @Bean trong @Component? proxyBeanMethods là gì?"
level: mid
access: pro_only
order: 180
subtopic: ioc-beans
tags: [configuration, bean, cglib-proxy]
posts: [ioc-va-dependency-injection]
related: [spring-component-vs-bean-annotation, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "Trong một class `@Configuration` (mặc định), hai method `@Bean` là `a()` và `b()` đều gọi `pool()`, cũng là một method `@Bean`. Có bao nhiêu object `HttpPool` được tạo?"
  options:
    - "Ba: một cho container, một cho mỗi lời gọi"
    - "Một: proxy trả về bean singleton đã có"
    - "Hai: một cho `a()`, một cho `b()`"
    - "Không cái nào, vì `@Bean` method không được gọi lẫn nhau"
  answer: 1
  why: "Class `@Configuration` được bọc CGLIB proxy. Lời gọi `pool()` bị chặn lại và trả về bean singleton trong container, nên chỉ có một object."
  wrong:
    - "Đó là điều xảy ra ở lite mode (`@Component` hoặc `proxyBeanMethods = false`), khi mỗi lời gọi là một lần `new`."
    - "Proxy chặn mọi lời gọi tới `pool()`, nên `a()` và `b()` nhận cùng một bean."
    - "Gọi lẫn nhau là hợp lệ trong `@Configuration`; proxy sinh ra chính để hỗ trợ việc này."
---

## Trả lời ngắn

Class `@Configuration` được bọc **CGLIB proxy**: method `@Bean` gọi lẫn nhau nhận **cùng một singleton**. Trong `@Component` (lite mode) đó là lời gọi Java thường, mỗi lần tạo **object mới**.

| | `@Configuration` | `@Component` hoặc `proxyBeanMethods = false` |
|---|---|---|
| Gọi method `@Bean` khác | Lấy bean từ container | Tạo object mới |
| CGLIB proxy | Có | Không |

**3 ý phải nói:**

1. `@Configuration` có proxy, giữ đúng singleton.
2. Lite mode: gọi method là tạo object mới.
3. An toàn nhất: nhận dependency qua tham số.

## 1. Lỗi trông thế nào?

```java
@Component                         // lite mode
class ClientConfig {
    @Bean HttpPool pool() { return new HttpPool(); }
    @Bean PayClient pay()  { return new PayClient(pool()); }  // pool thứ hai
}
```

Container giữ một `HttpPool`, còn `PayClient` cầm một cái khác mà Spring không quản lý.

## 2. Sửa thế nào?

Nhận bean qua **tham số**, đúng ở cả hai chế độ:

```java
@Bean PayClient pay(HttpPool pool) { return new PayClient(pool); }
```

## 3. `proxyBeanMethods = false` để làm gì?

Bỏ proxy thì khởi động nhanh và nhẹ hơn. `@AutoConfiguration` của Spring Boot tắt proxy sẵn.

## Câu hỏi nối tiếp

- **Vì sao class `@Configuration` không được `final`?** CGLIB tạo class con để chặn lời gọi.
- **`@SpringBootApplication` có proxy không?** Có, mặc định `proxyBeanMethods = true`.
- **Bẫy:** "`@Bean` ở đâu cũng cho singleton." Bean trong container là singleton, nhưng gọi thẳng method ở lite mode vẫn tạo object khác.
