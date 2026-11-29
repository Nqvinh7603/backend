---
title: "Vòng đời một bean gồm những bước nào? BeanPostProcessor và BeanFactoryPostProcessor khác nhau thế nào?"
level: mid
access: free
order: 170
subtopic: ioc-beans
tags: [bean-lifecycle, beanpostprocessor, startup]
posts: [ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor, spring-boot-auto-configuration-va-vong-doi]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-boot-auto-configuration-how-it-works]
---

## Trả lời ngắn

Bean đi qua: đọc **definition** → **khởi tạo** → **inject dependency** → callback `*Aware` → **`postProcessBeforeInitialization`** → `@PostConstruct` → **`postProcessAfterInitialization`** (nơi tạo proxy AOP) → sẵn sàng → `@PreDestroy` khi đóng context. **`BeanFactoryPostProcessor`** sửa metadata trước khi có bean nào; **`BeanPostProcessor`** xử lý từng instance sau khi tạo.

## 1. Các bước theo thứ tự?

1. Nạp `BeanDefinition`; `BeanFactoryPostProcessor` được sửa chúng.
2. Gọi constructor, inject dependency.
3. `BeanNameAware`, `ApplicationContextAware`…
4. `BeanPostProcessor.postProcessBeforeInitialization`.
5. `@PostConstruct` → `afterPropertiesSet()` → `init-method` (thứ tự cố định).
6. `postProcessAfterInitialization`: auto-proxy cho `@Transactional`/`@Async` tạo ở đây.
7. Đóng context: `@PreDestroy` → `destroy()`.

## 2. Hai loại post processor khác nhau thế nào?

| Tiêu chí | BeanFactoryPostProcessor | BeanPostProcessor |
|---|---|---|
| Lúc chạy | Sau khi nạp definition, trước khi tạo bean | Quanh bước init của từng bean |
| Tác động lên | `BeanDefinition` (class, scope, property) | Object thật, có thể trả object khác (proxy) |
| Ví dụ | `PropertySourcesPlaceholderConfigurer` (`${...}`), `ConfigurationClassPostProcessor` | `AutowiredAnnotationBeanPostProcessor`, `CommonAnnotationBeanPostProcessor`, auto-proxy creator |

## 3. Gọi method `@Transactional` trong `@PostConstruct` có transaction không?

**Không.** Proxy tạo ở bước 6, còn `@PostConstruct` chạy ở bước 5 trên **object gốc**.

```java
@PostConstruct
void init() { this.loadDefaults(); }   // loadDefaults là @Transactional: không có transaction
```

## 4. Việc nặng lúc khởi động đặt ở đâu?

| Hook | Lúc chạy |
|---|---|
| `@PostConstruct` | Bean vừa init, context chưa xong |
| `CommandLineRunner`/`ApplicationRunner` | Sau khi cả context refresh |
| `ApplicationReadyEvent` | Sau runner, app sẵn sàng nhận traffic |

Warm cache hay migration nhỏ: đặt ở runner hoặc listener.

## Tóm tắt

- Definition → instance → inject → Aware → before-init → init callback → after-init (proxy).
- BFPP sửa definition; BPP sửa hoặc bọc instance.
- `@PostConstruct` chạy trên object gốc, chưa có proxy.
- Việc nặng: runner hoặc `ApplicationReadyEvent`.

## Câu hỏi nối tiếp

- **Khai báo BPP bằng `@Bean` cần lưu ý gì?** Để method `static`; nếu không, một số bean bị tạo sớm và "không đủ điều kiện cho auto-proxying".
- **Tự viết BPP để làm gì?** Ví dụ bọc mọi bean có annotation `@Timed` bằng proxy đo thời gian.
- **Exception trong `CommandLineRunner`?** App dừng khởi động; hợp cho kiểm tra bắt buộc.
- **Bẫy:** "`@PostConstruct` chạy khi app đã sẵn sàng." Nó chạy giữa quá trình tạo bean, trước khi có proxy và trước khi web server nhận request.
