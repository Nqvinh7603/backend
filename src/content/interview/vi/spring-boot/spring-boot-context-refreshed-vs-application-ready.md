---
title: "`ContextRefreshedEvent` khác `ApplicationReadyEvent` thế nào? Bean được quét và auto-config chạy lúc nào?"
level: mid
access: pro
order: 300
subtopic: boot-config
tier: extended
tags: [spring-boot, startup, lifecycle, component-scan]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works, spring-component-scan-base-package, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "Bạn cần chạy một đoạn code đúng một lần, sau khi Tomcat đã lắng nghe và mọi `ApplicationRunner` đã chạy xong. Chọn chỗ nào?"
  options:
    - "`ContextRefreshedEvent`, vì lúc đó mọi bean đã sẵn sàng"
    - "`ApplicationReadyEvent`, vì nó phát sau web server và các runner"
    - "`BeanPostProcessor.postProcessAfterInitialization`, vì đó là bước cuối tạo bean"
    - "`@PostConstruct` trên `@Configuration`, vì chạy trước auto-configuration"
  answer: 1
  why: "`ApplicationReadyEvent` được phát cuối cùng, sau web server và các runner. Ở `ContextRefreshedEvent` port đã mở nhưng chưa runner nào chạy, và nó có thể được phát lại khi có context con."
  wrong:
    - "Bean đã sẵn sàng thật, nhưng lúc đó chưa runner nào chạy, và event này có thể được phát nhiều lần khi có context con."
    - "Nó được gọi cho từng bean trong lúc tạo bean, tức nhiều lần và trước khi web server lẫn runner chạy."
    - "`@PostConstruct` chạy lúc bean đó vừa được tạo, giữa quá trình refresh, khi Tomcat chưa lắng nghe và chưa runner nào chạy."
---

## Trả lời ngắn

Scan, auto-config, tạo bean và mở port đều nằm trong bước refresh. Xong bước đó Spring phát `ContextRefreshedEvent`, chạy runner, rồi phát `ApplicationReadyEvent` khi app sẵn sàng nhận traffic.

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

1. Component scan và auto-config chạy trong refresh.
2. Ở `ContextRefreshedEvent` port đã mở, runner chưa chạy.
3. Việc sau khởi động đặt ở runner hoặc `ApplicationReadyEvent`.

## 1. Component scan chạy trước auto-configuration

`main()` gọi `SpringApplication.run`, và hàm này refresh context. Đầu tiên Spring đọc các class có `@Service`, `@Repository`… từ package của `@SpringBootApplication` trở xuống ([component scan](https://steelreed.com/interview/spring-boot/spring-component-scan-base-package/)).

Sau đó mới xét tới [auto-configuration](https://steelreed.com/interview/spring-boot/spring-boot-auto-configuration-how-it-works/). Nhờ thứ tự này, `@ConditionalOnMissingBean` biết bạn đã khai `DataSource` riêng hay chưa trước khi tạo bản mặc định. Có đủ định nghĩa rồi Spring mới tạo các singleton bean và mở port.

## 2. Runner chạy giữa `ContextRefreshedEvent` và `ApplicationReadyEvent`

Giả sử một `ApplicationRunner` nạp cache mất 20 giây. `ContextRefreshedEvent` phát trước 20 giây đó: bean đã đủ, Tomcat đã nghe port, nhưng cache còn trống. `ApplicationReadyEvent` phát sau khi runner chạy xong, và readiness lúc đó mới chuyển sang nhận traffic.

App có context con thì `ContextRefreshedEvent` có thể tới nhiều lần, nên code đặt ở đó dễ chạy lặp.

## 3. Chọn chỗ đặt code khởi tạo

Việc phải xong trước khi nhận traffic, như nạp cache, đặt trong `ApplicationRunner`. Việc cần app đã sẵn sàng, như báo cho hệ thống khác, đặt ở `ApplicationReadyEvent`.

`@PostConstruct` chỉ nên kiểm tra và chuẩn bị nội bộ cho bean. Gọi mạng ở đó làm cả bước refresh phải chờ, còn gọi ngược vào chính app sẽ lỗi vì port chưa mở.

## Câu hỏi nối tiếp

- **Khởi động lỗi thì có event nào?** `ApplicationFailedEvent`; chạy với `--debug` để xem báo cáo điều kiện auto-config.
- **Bật `spring.main.lazy-initialization=true` thì sao?** Bean được tạo ở lần dùng đầu; khởi động nhanh hơn, request đầu chậm hơn.
- **Bẫy:** Thấy port đã mở mà cho traffic vào ngay thì request có thể tới khi runner chưa nạp xong dữ liệu. Hãy dựa vào readiness.
