---
title: "Vòng đời một bean gồm những bước nào? BeanPostProcessor và BeanFactoryPostProcessor khác nhau thế nào?"
level: mid
access: free
order: 60
tags: [bean-lifecycle, beanpostprocessor, startup]
posts: [ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor, spring-boot-auto-configuration-va-vong-doi]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-boot-auto-configuration-how-it-works]
---

## Trả lời ngắn

Các bước chính: đọc bean definition → `BeanFactoryPostProcessor` sửa definition → khởi tạo instance → inject dependency → các `*Aware` callback → `BeanPostProcessor.postProcessBeforeInitialization` → `@PostConstruct`, `afterPropertiesSet()`, `init-method` → `postProcessAfterInitialization` (nơi tạo proxy AOP) → bean sẵn sàng → khi đóng context: `@PreDestroy`, `destroy()`. `BeanFactoryPostProcessor` làm việc trên metadata trước khi bean nào được tạo; `BeanPostProcessor` làm việc trên từng instance sau khi tạo.

## Giải thích sâu

| | BeanFactoryPostProcessor | BeanPostProcessor |
|---|---|---|
| Thời điểm | Sau khi nạp definition, trước khi tạo bean | Quanh bước init của từng bean |
| Tác động | `BeanDefinition` (class, scope, property) | Object thật, có thể trả về object khác (proxy) |
| Ví dụ | `PropertySourcesPlaceholderConfigurer` resolve `${...}`, `ConfigurationClassPostProcessor` xử lý `@Configuration` | `AutowiredAnnotationBeanPostProcessor`, `CommonAnnotationBeanPostProcessor` (`@PostConstruct`), auto-proxy creator cho `@Transactional`/`@Async` |

Thứ tự ba init callback cố định: `@PostConstruct` → `InitializingBean.afterPropertiesSet()` → `init-method`. Vì proxy được tạo ở `postProcessAfterInitialization`, trong `@PostConstruct` bạn đang làm việc với object gốc: gọi một method `@Transactional` của chính nó tại đây sẽ không có transaction.

Về khởi động ứng dụng: `@PostConstruct` chạy khi bean đó vừa init xong, context chưa sẵn sàng hết. `CommandLineRunner`/`ApplicationRunner` chạy sau khi toàn bộ context đã refresh, còn `ApplicationReadyEvent` phát ra sau runner, lúc app sẵn sàng nhận traffic. Việc nặng (warm cache, chạy migration nhỏ) nên đặt ở runner hoặc listener, không ở `@PostConstruct`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: một `BeanPostProcessor` khai báo bằng `@Bean` không-static có thể làm một số bean bị khởi tạo sớm và "không đủ điều kiện cho auto-proxying"; khai báo method `static`.
- Ý ghi điểm: kể được ví dụ tự viết BPP, ví dụ bọc mọi bean có annotation `@Timed` bằng proxy đo thời gian.
- Exception trong `CommandLineRunner` làm ứng dụng dừng khởi động; đó là hành vi mong muốn cho kiểm tra bắt buộc.
- **Hiểu lầm thường gặp:** "@PostConstruct chạy khi app đã sẵn sàng". Nó chạy giữa quá trình tạo bean, trước khi proxy được gắn và trước khi web server nhận request.
