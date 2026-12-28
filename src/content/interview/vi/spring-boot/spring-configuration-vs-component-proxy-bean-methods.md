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

Class `@Configuration` được bọc CGLIB proxy, nên method `@Bean` gọi nhau vẫn nhận cùng một singleton. Trong `@Component` (lite mode), đó là lời gọi Java thường, tạo object mới.

| | `@Configuration` | `@Component` hoặc `proxyBeanMethods = false` |
|---|---|---|
| Gọi method `@Bean` khác | Lấy bean từ container | Tạo object mới |
| CGLIB proxy | Có | Không |

**3 ý phải nói:**

1. `@Configuration` có proxy, giữ đúng singleton.
2. Lite mode: gọi method là tạo object mới.
3. An toàn nhất: nhận dependency qua tham số.

## 1. Lite mode tạo ra `HttpPool` thứ hai

Đặt breakpoint trong constructor của `HttpPool` rồi khởi động app, bạn sẽ thấy nó dừng hai lần:

```java
@Component                         // lite mode
class ClientConfig {
    @Bean HttpPool pool() { return new HttpPool(); }
    @Bean PayClient pay()  { return new PayClient(pool()); }  // pool thứ hai
}
```

Lần một là Spring gọi `pool()` để tạo bean. Lần hai là `pay()` tự gọi `pool()`. `PayClient` giữ object thứ hai, thứ Spring không biết tới, nên lúc tắt app không ai đóng nó, và số liệu đo trên bean `HttpPool` không có phần kết nối của `PayClient`.

Đổi `@Component` thành `@Configuration` thì proxy chặn lời gọi trong `pay()` và trả bean có sẵn. Thêm bao nhiêu method gọi `pool()` cũng chỉ có một object.

## 2. Nhận bean qua tham số thì chế độ nào cũng đúng

```java
@Bean PayClient pay(HttpPool pool) { return new PayClient(pool); }
```

Spring tìm bean `HttpPool` và truyền vào, không ai gọi `pool()` trực tiếp nữa. Nên viết kiểu này ngay cả trong `@Configuration`, vì sau này có người đổi annotation thì code vẫn chạy đúng.

## 3. `proxyBeanMethods = false` bỏ proxy để khởi động nhẹ hơn

Spring không phải sinh class con cho từng class cấu hình, đáng kể khi app có hàng trăm auto-configuration. `@AutoConfiguration` của Boot tắt sẵn. Tắt rồi thì class chạy ở lite mode, nên các method `@Bean` không được gọi nhau.

## Câu hỏi nối tiếp

- **Vì sao class `@Configuration` không được `final`?** CGLIB phải tạo class con để chặn lời gọi. Tắt `proxyBeanMethods` thì `final` được.
- **`@SpringBootApplication` có proxy không?** Có, mặc định `proxyBeanMethods = true`.
- **Bẫy:** Lite mode không báo lỗi gì. App vẫn chạy với hai pool, tới khi số kết nối cao gấp đôi dự tính mới có người đi tìm.
