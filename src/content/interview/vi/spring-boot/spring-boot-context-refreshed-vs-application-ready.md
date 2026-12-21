---
title: "`ContextRefreshedEvent` khác `ApplicationReadyEvent` thế nào? Bean được quét và auto-config chạy lúc nào?"
level: mid
access: pro
order: 250
subtopic: boot-config
tags: [spring-boot, startup, lifecycle, component-scan]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works, spring-component-scan-base-package, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "Bạn cần gọi HTTP health check nội bộ sau khi Tomcat đã bind port. Listener nào phù hợp?"
  options:
    - "`ContextRefreshedEvent`, vì lúc đó mọi bean đã sẵn sàng"
    - "`ApplicationReadyEvent`, vì server web đã chạy xong pha khởi động"
    - "`BeanPostProcessor.postProcessAfterInitialization`, vì đó là bước cuối tạo bean"
    - "`@PostConstruct` trên `@Configuration`, vì chạy trước auto-configuration"
  answer: 1
  why: "Ready xảy ra sau khi các `SmartLifecycle` (gồm embedded server) đã start. ContextRefreshed chỉ có nghĩa container refresh xong; port có thể chưa lắng nghe."
---

## Trả lời ngắn

Khởi động Spring Boot: **refresh context** (scan + auto-config + tạo bean) rồi mới **start embedded server**. `ContextRefreshedEvent` = container xong; `ApplicationReadyEvent` = app **sẵn sàng nhận traffic**.

```mermaid
flowchart TD
  M["main()"] --> R["refresh(): scan @Component,<br/>@EnableAutoConfiguration"]
  R --> B["Tạo bean, proxy @Transactional..."]
  B --> C["ContextRefreshedEvent"]
  C --> L["SmartLifecycle.start()<br/>Tomcat bind port"]
  L --> D["ApplicationReadyEvent"]
```

**3 ý phải nói:**

1. `@ComponentScan` và auto-config chạy trong **refresh**, không phải lúc `main` return.
2. `ContextRefreshed` chưa đảm bảo port đã mở.
3. Init sau startup: `ApplicationRunner` / `ApplicationReadyEvent`, không `@PostConstruct` gọi mạng nặng.

## 1. Bean được “tìm” theo thứ tự nào?

Giống mở cửa hàng: kê kho hàng tay (`@Component` trong package scan) trước, rồi nhà cung cấp tự động (`AutoConfiguration`) chỉ bổ sung cái còn thiếu.

- **Component scan**: đọc class có `@Service`, `@Repository`… trong package của `@SpringBootApplication` trở xuống; chi tiết xem [component scan](https://steelreed.com/interview/spring-boot/spring-component-scan-base-package/).
- **Auto-configuration**: sau bean của app, có `@ConditionalOnMissingBean` mới tạo mặc định; xem [auto-configuration](https://steelreed.com/interview/spring-boot/spring-boot-auto-configuration-how-it-works/).
- **`@SpringBootApplication`** chỉ bật hai cơ chế trên; không “đăng ký” từng bean bằng tay.

## 2. Hai event khác nhau ở điểm nào?

| Event | Lúc này |
|---|---|
| `ContextRefreshedEvent` | Mọi singleton bean đã khởi tạo; có thể refresh lại nếu có context con |
| `ApplicationReadyEvent` | `SpringApplication.run` sắp xong; web server đã **start** |

`CommandLineRunner` / `ApplicationRunner` chạy **giữa** hai mốc: sau refresh, **trước** ready.

## 3. Hay gặp trong phỏng vấn / prod?

- Warm-up cache, đăng ký service discovery: dùng `ApplicationRunner` hoặc listen `ApplicationReadyEvent`.
- Tránh gọi API trong `@PostConstruct` của bean được tạo sớm: Tomcat có thể chưa lắng nghe.
- Test integration: `@SpringBootTest(webEnvironment = RANDOM_PORT)` chỉ an toàn inject `TestRestTemplate` sau context **ready**.

## Câu hỏi nối tiếp

- **Failed event nào báo lỗi scan?** `ApplicationFailedEvent` kèm báo cáo `ConditionEvaluationReport` với `--debug`.
- **Lazy init (`spring.main.lazy-initialization=true`) thì sao?** Bean tạo lười lúc **dùng lần đầu**, không phải lúc refresh; startup nhanh hơn, request đầu chậm.
- **Bẫy:** "`ContextRefreshed` là lúc app đã chạy." Chỉ có nghĩa IoC container xong; port và job nền có thể chưa start.