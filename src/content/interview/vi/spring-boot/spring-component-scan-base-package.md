---
title: "Component scan hoạt động thế nào? Vì sao có @Service mà Spring vẫn báo không tìm thấy bean?"
level: junior
access: free
order: 130
subtopic: ioc-beans
tags: [component-scan, bean, spring-boot]
posts: [spring-boot-auto-configuration-va-vong-doi, ioc-va-dependency-injection]
related: [springbootapplication-and-starters, spring-component-vs-bean-annotation, custom-spring-boot-starter-auto-configuration]
quiz:
  question: "Class chính ở `com.shop.app`, còn `PaymentService` có `@Service` ở `com.shop.payment`. Khởi động báo không tìm thấy bean. Vì sao?"
  options:
    - "`@Service` không được scan, chỉ `@Component` mới được"
    - "Thiếu `@Autowired` trên class `PaymentService`"
    - "Scan chỉ quét từ `com.shop.app` trở xuống, `com.shop.payment` nằm ngoài"
    - "Bean ở package khác phải được khai báo trong `application.yml`"
  answer: 2
  why: "Spring Boot scan từ package của class `@SpringBootApplication` trở xuống. `@Service` là một `@Component` nên vẫn được scan nếu nằm trong phạm vi; sửa bằng cách dời class chính lên `com.shop`."
---

## Trả lời ngắn

**Component scan** duyệt classpath, tìm class có `@Component` (và `@Service`, `@Repository`…) rồi đăng ký thành bean. Spring Boot **quét từ package của class chính trở xuống**; bean "không tìm thấy" thường vì class nằm **ngoài** phạm vi đó.

```mermaid
flowchart TD
  A["com.shop.Application<br/>@SpringBootApplication"] -->|"quét xuống"| O["com.shop.order"]
  A -->|"quét xuống"| P["com.shop.payment"]
  X["com.common.AuditService"] -->|"ngoài phạm vi"| N["Không tìm thấy bean"]
```

**3 ý phải nói:**

1. Scan tìm class có **stereotype** trong package chỉ định và tạo bean.
2. Spring Boot quét **từ package của class `@SpringBootApplication` trở xuống**.
3. Bean ngoài phạm vi: dời class chính, **`@Import`** hoặc **`scanBasePackages`**; thư viện dùng chung thì dùng **auto-configuration**, không dựa vào scan.

## 1. Không có component scan thì sao?

Mọi bean phải khai báo tay bằng `@Bean`, thêm class mới là sửa file cấu hình:

```java
@Configuration
class AppConfig {
    @Bean UserService userService(UserRepository r) { return new UserService(r); }
    @Bean OrderService orderService(PaymentService p) { return new OrderService(p); }
    // ... thêm 50 bean nữa
}
```

Với scan, chỉ cần đánh `@Service` lên class là đủ.

## 2. Phạm vi quét mặc định là gì?

```text
com.acme.shop.ShopApplication      ← @SpringBootApplication ở đây
com.acme.shop.order.OrderService   ← được quét
com.acme.common.IdGenerator        ← KHÔNG được quét (package anh em)
```

Cách sửa, theo thứ tự nên dùng:

- **Dời class chính** lên package gốc (`com.acme`).
- **`@Import(IdGenerator.class)`** khi chỉ cần vài class.
- **`scanBasePackages = "com.acme"`** khi thật sự cần quét rộng hơn.

## 3. Thư viện dùng chung có nên dựa vào scan không?

**Không.** Bắt mọi service đặt đúng package để thư viện "tự lên" là ràng buộc ngầm. Thư viện nên cung cấp **auto-configuration** (đăng ký trong `META-INF/spring/...AutoConfiguration.imports`): app chỉ cần thêm dependency, và vẫn ghi đè được bean.

## 4. Loại bớt class khỏi scan thế nào?

```java
@ComponentScan(excludeFilters = @ComponentScan.Filter(
    type = FilterType.REGEX, pattern = "com\\.acme\\.legacy\\..*"))
```

Hay dùng hơn: bật/tắt bean theo môi trường bằng `@Profile` hoặc `@ConditionalOnProperty`, thay vì loại khỏi scan.

## Câu hỏi nối tiếp

- **Khai báo thêm `@ComponentScan` cạnh `@SpringBootApplication` có sao không?** Nó thay bộ lọc mặc định của Boot (`TypeExcludeFilter`, `AutoConfigurationExcludeFilter`), có thể quét nhầm cả class auto-config; dùng `scanBasePackages` thay thế.
- **Scan có làm khởi động chậm?** Quét package quá rộng (`com`) tốn thời gian và dễ tạo bean ngoài ý muốn; giữ phạm vi hẹp.
- **Test slice như `@WebMvcTest` có quét mọi bean?** Không, chỉ quét bean tầng web; service phải mock.
- **Bẫy:** "Có `@Service` là chắc chắn thành bean." Chỉ khi class nằm trong package được quét, hoặc được `@Import`.
