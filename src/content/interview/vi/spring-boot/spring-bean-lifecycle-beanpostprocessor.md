---
title: "Vòng đời một bean gồm những bước nào? BeanPostProcessor và BeanFactoryPostProcessor khác nhau thế nào?"
level: mid
access: free
order: 170
subtopic: ioc-beans
tags: [bean-lifecycle, beanpostprocessor, startup]
posts: [ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor, spring-boot-auto-configuration-va-vong-doi]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "Trong `@PostConstruct` của `ReportService`, bạn gọi `this.rebuild()`, một method `@Transactional` của chính bean đó. Có transaction không?"
  options:
    - "Không: `@PostConstruct` chạy trên object gốc, proxy chưa được tạo"
    - "Có: Spring tạo proxy trước khi gọi `@PostConstruct`"
    - "Có, nhưng chỉ khi bean có scope singleton"
    - "Không, vì `@PostConstruct` luôn chạy trên một thread riêng"
  answer: 0
  why: "Proxy AOP được tạo ở `postProcessAfterInitialization`, sau `@PostConstruct`, và gọi qua `this` cũng bỏ qua proxy. Việc cần transaction lúc khởi động đặt ở runner hoặc `ApplicationReadyEvent`."
---

## Trả lời ngắn

Bean đi từ **definition** → **khởi tạo** → **inject** → callback → **`postProcessAfterInitialization`** (nơi tạo proxy AOP) → sẵn sàng → `@PreDestroy`. **`BeanFactoryPostProcessor`** sửa metadata trước khi có bean; **`BeanPostProcessor`** xử lý từng instance.

```mermaid
flowchart TD
  D["Bean definition"] -->|"BeanFactoryPostProcessor"| I["Khởi tạo + inject"]
  I --> A["Callback *Aware"]
  A --> B["BPP before-init<br/>@PostConstruct"]
  B --> P["BPP after-init<br/>tạo proxy AOP"]
  P --> R["Sẵn sàng, rồi @PreDestroy"]
```

**3 ý phải nói:**

1. Thứ tự: definition → instance → inject → Aware → before-init → `@PostConstruct` → **after-init (proxy)**.
2. **BFPP** sửa definition trước khi có bean nào; **BPP** sửa hoặc bọc từng instance.
3. `@PostConstruct` chạy trên **object gốc, chưa có proxy**; việc nặng đặt ở runner hoặc **`ApplicationReadyEvent`**.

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

## Câu hỏi nối tiếp

- **Khai báo BPP bằng `@Bean` cần lưu ý gì?** Để method `static`; nếu không, một số bean bị tạo sớm và "không đủ điều kiện cho auto-proxying".
- **Tự viết BPP để làm gì?** Ví dụ bọc mọi bean có annotation `@Timed` bằng proxy đo thời gian.
- **Exception trong `CommandLineRunner`?** App dừng khởi động; hợp cho kiểm tra bắt buộc.
- **Bẫy:** "`@PostConstruct` chạy khi app đã sẵn sàng." Nó chạy giữa quá trình tạo bean, trước khi có proxy và trước khi web server nhận request.
