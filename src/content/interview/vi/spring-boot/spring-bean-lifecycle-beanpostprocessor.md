---
title: "Lifecycle của một bean gồm những bước nào? BeanPostProcessor và BeanFactoryPostProcessor khác nhau thế nào?"
level: mid
access: pro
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
  wrong:
    - "Thứ tự ngược lại: proxy được tạo ở `postProcessAfterInitialization`, sau khi `@PostConstruct` đã chạy."
    - "Scope không đổi thứ tự tạo bean. Singleton hay không thì gọi qua `this` vẫn đi thẳng vào object gốc."
    - "`@PostConstruct` chạy trên chính thread đang tạo bean. Không có transaction là do lời gọi không đi qua proxy."
---

## Trả lời ngắn

Bean đi qua: **định nghĩa** → **khởi tạo** → **inject** → `@PostConstruct` → **tạo proxy** → sẵn sàng → `@PreDestroy`. **`BeanFactoryPostProcessor`** sửa định nghĩa trước khi có bean; **`BeanPostProcessor`** xử lý từng object.

```mermaid
flowchart TD
  D["Bean definition"] -->|"BeanFactoryPostProcessor"| I["Khởi tạo + inject"]
  I --> A["Callback *Aware"]
  A --> B["BPP before-init<br/>@PostConstruct"]
  B --> P["BPP after-init<br/>tạo proxy AOP"]
  P --> R["Sẵn sàng, rồi @PreDestroy"]
```




**3 ý phải nói:**

1. Proxy tạo sau `@PostConstruct`.
2. BFPP sửa định nghĩa, BPP sửa object.
3. Việc nặng lúc khởi động đặt ở runner.

## 1. Các bước theo thứ tự?

Giống lắp ráp xe: bản vẽ → khung xe → gắn linh kiện → kiểm tra → sơn và dán tem (proxy) → giao xe.

1. Nạp định nghĩa bean; `BeanFactoryPostProcessor` được sửa chúng.
2. Gọi constructor, inject dependency.
3. `postProcessBeforeInitialization` → `@PostConstruct`.
4. `postProcessAfterInitialization`: **proxy cho `@Transactional`, `@Async` tạo ở đây**.
5. Đóng context: `@PreDestroy`.

## 2. Gọi method `@Transactional` trong `@PostConstruct` có transaction không?

**Không.** `@PostConstruct` chạy trên **object gốc**, proxy chưa được tạo.

```java
@PostConstruct
void init() { this.loadDefaults(); }   // loadDefaults là @Transactional: không có transaction
```

## 3. Việc nặng lúc khởi động đặt ở đâu?

| Hook | Lúc chạy |
|---|---|
| `@PostConstruct` | Bean vừa xong, context chưa xong |
| `ApplicationRunner` | Sau khi cả context sẵn sàng |
| `ApplicationReadyEvent` | App sẵn sàng nhận request |

## Câu hỏi nối tiếp

- **Ví dụ BeanFactoryPostProcessor?** `PropertySourcesPlaceholderConfigurer` thay `${...}`.
- **Khai báo BPP bằng `@Bean`?** Để method `static`, tránh tạo bean khác quá sớm.
- **Bẫy:** "`@PostConstruct` chạy khi app đã sẵn sàng." Nó chạy giữa lúc tạo bean, trước khi có proxy.
