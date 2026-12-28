---
title: "Lifecycle của một bean gồm những bước nào? BeanPostProcessor và BeanFactoryPostProcessor khác nhau thế nào?"
level: mid
access: pro
order: 200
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

Bean được tạo, inject, chạy `@PostConstruct`, rồi mới bọc proxy. `BeanFactoryPostProcessor` sửa định nghĩa trước khi có bean; `BeanPostProcessor` xử lý từng object.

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

## 1. Từ bean definition tới lúc đóng context

Khi context bắt đầu khởi động, `ReportService` mới chỉ là một bean definition gồm tên class, scope và dependency. Từ đó Spring đi lần lượt:

1. `BeanFactoryPostProcessor` sửa các definition.
2. Spring gọi constructor và inject dependency.
3. `BeanPostProcessor` chạy bước before-init, gọi `@PostConstruct`.
4. `BeanPostProcessor` chạy bước after-init, tạo proxy cho `@Transactional`, `@Async`.
5. Context đóng thì `@PreDestroy` chạy.

## 2. Gọi `@Transactional` trong `@PostConstruct` không có transaction

```java
@PostConstruct
void init() { this.loadDefaults(); }   // loadDefaults là @Transactional: không có transaction
```

`init()` chạy ở bước 3, còn proxy tới bước 4 mới có, nên code đang chạy trên object gốc. Lời gọi qua `this` cũng không bao giờ đi qua proxy.

## 3. Nạp dữ liệu lúc khởi động bằng `ApplicationRunner`

`ApplicationRunner` chạy khi cả context đã sẵn sàng. Gọi `loadDefaults()` của bean được inject vào runner thì có transaction. Việc cần chờ app sẵn sàng nhận request thì đặt ở `ApplicationReadyEvent`, phát sau các runner. `@PostConstruct` chỉ nên giữ việc nhẹ của riêng bean.

## Câu hỏi nối tiếp

- **Ví dụ `BeanFactoryPostProcessor`?** `PropertySourcesPlaceholderConfigurer` thay `${...}`.
- **Khai báo BPP bằng `@Bean`?** Để method `static`, tránh tạo bean khác quá sớm.
- **Bẫy:** Coi `@PostConstruct` là lúc app đã sẵn sàng. Lúc đó có thể bean khác còn chưa được tạo, và chính bean này chưa có proxy.
