---
title: "`ContextRefreshedEvent` khác `ApplicationReadyEvent` thế nào? Bean được quét và auto-config chạy lúc nào?"
level: mid
access: pro
order: 250
subtopic: boot-config
tier: extended
tags: [spring-boot, startup, lifecycle, component-scan]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works, spring-component-scan-base-package, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "Bạn cần chạy một đoạn code đúng một lần, sau khi Tomcat đã lắng nghe và mọi `ApplicationRunner` đã chạy xong. Chọn chỗ nào?"
  options:
    - "`ContextRefreshedEvent`, vì lúc đó mọi bean đã sẵn sàng"
    - "`ApplicationReadyEvent`, vì nó bắn sau web server và các runner"
    - "`BeanPostProcessor.postProcessAfterInitialization`, vì đó là bước cuối tạo bean"
    - "`@PostConstruct` trên `@Configuration`, vì chạy trước auto-configuration"
  answer: 1
  why: "`ApplicationReadyEvent` bắn cuối cùng, sau web server và các runner. Ở `ContextRefreshedEvent` port đã mở nhưng chưa runner nào chạy, và nó có thể bắn lại khi có context con."
  wrong:
    - "Bean đã sẵn sàng thật, nhưng lúc đó chưa runner nào chạy, và event này có thể bắn nhiều lần khi có context con."
    - "Nó được gọi cho từng bean trong lúc tạo bean, tức nhiều lần và trước khi web server lẫn runner chạy."
    - "`@PostConstruct` chạy lúc bean đó vừa được tạo, giữa quá trình refresh, khi Tomcat chưa lắng nghe và chưa runner nào chạy."
---

## Trả lời ngắn

Spring Boot **refresh context** (scan, auto-config, tạo bean, start web server) rồi **chạy runner**. `ContextRefreshedEvent` = container xong; `ApplicationReadyEvent` = app **sẵn sàng nhận traffic**.

```mermaid
flowchart TD
  M["main()"] --> R["refresh(): scan @Component,<br/>@EnableAutoConfiguration"]
  R --> B["Tạo bean, proxy @Transactional..."]
  B --> L["SmartLifecycle.start()<br/>Tomcat bind port"]
  L --> C["ContextRefreshedEvent"]
  C --> N["ApplicationRunner,<br/>CommandLineRunner"]
  N --> D["ApplicationReadyEvent"]
```

**3 ý phải nói:**

1. `@ComponentScan` và auto-config chạy trong **refresh**, không phải lúc `main` return.
2. Ở `ContextRefreshed` port đã mở, runner chưa chạy.
3. Init sau startup: `ApplicationRunner` / `ApplicationReadyEvent`, không `@PostConstruct` gọi mạng nặng.

## 1. Bean được “tìm” theo thứ tự nào?

Giống mở cửa hàng: kê kho hàng tay (`@Component` trong package scan) trước, rồi nhà cung cấp tự động (`AutoConfiguration`) chỉ bổ sung cái còn thiếu.

- **Component scan**: đọc class có `@Service`, `@Repository`… trong package của `@SpringBootApplication` trở xuống; chi tiết xem [component scan](https://steelreed.com/interview/spring-boot/spring-component-scan-base-package/).
- **Auto-configuration**: sau bean của app, có `@ConditionalOnMissingBean` mới tạo mặc định; xem [auto-configuration](https://steelreed.com/interview/spring-boot/spring-boot-auto-configuration-how-it-works/).
- **`@SpringBootApplication`** chỉ bật hai cơ chế trên; không “đăng ký” từng bean bằng tay.

## 2. Hai event khác nhau ở điểm nào?

| Event | Lúc này |
|---|---|
| `ContextRefreshedEvent` | Mọi singleton bean đã khởi tạo, web server đã **start**; có thể bắn lại nếu có context con |
| `ApplicationReadyEvent` | `SpringApplication.run` sắp xong; các runner đã **chạy xong** |

`CommandLineRunner` / `ApplicationRunner` chạy **giữa** hai mốc: sau refresh, **trước** ready.

## 3. Hay gặp trong phỏng vấn / prod?

- Warm-up cache, đăng ký service discovery: dùng `ApplicationRunner` hoặc listen `ApplicationReadyEvent`.
- Tránh gọi API trong `@PostConstruct` của bean được tạo sớm: Tomcat có thể chưa lắng nghe.
- Test integration: `@SpringBootTest(webEnvironment = RANDOM_PORT)` chỉ an toàn inject `TestRestTemplate` sau context **ready**.

## Câu hỏi nối tiếp

- **Failed event nào báo lỗi scan?** `ApplicationFailedEvent` kèm báo cáo `ConditionEvaluationReport` với `--debug`.
- **Lazy init (`spring.main.lazy-initialization=true`) thì sao?** Bean tạo lười lúc **dùng lần đầu**, không phải lúc refresh; startup nhanh hơn, request đầu chậm.
- **Bẫy:** "`ContextRefreshed` là lúc app đã sẵn sàng." Port đã mở nhưng runner chưa chạy, readiness chưa nhận traffic.