---
title: "@SpringBootApplication gồm những gì? Starter khác auto-configuration thế nào?"
level: junior
access: pro
order: 220
subtopic: boot-config
tags: [spring-boot, starter, auto-configuration]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, spring-boot-property-precedence-configurationproperties, custom-spring-boot-starter-auto-configuration, spring-component-scan-base-package]
quiz:
  question: "Muốn đổi Tomcat sang Jetty trong một app Spring Boot web. Cách đúng là gì?"
  options:
    - "Thêm `@EnableJetty` lên class chính"
    - "Viết `@Bean` tạo Jetty server và giữ nguyên starter"
    - "Loại `spring-boot-starter-tomcat` rồi thêm `spring-boot-starter-jetty`"
    - "Đặt `server.type=jetty` trong `application.yml`"
  answer: 2
  why: "Starter chỉ mang thư viện vào, auto-config nhìn classpath để chọn server. Đổi starter thì auto-config tự tạo Jetty; không có annotation hay property nào chọn server."
  wrong:
    - "Spring Boot không có annotation `@EnableJetty`. Server được chọn theo thư viện có trên classpath."
    - "Starter web mặc định kéo Tomcat về chứ không kéo Jetty. Việc cần làm là đổi dependency, rồi Boot tự dựng Jetty."
    - "Không có property `server.type`. Boot chọn server theo classpath, không theo cấu hình."
---

## Trả lời ngắn

**`@SpringBootApplication`** gộp `@SpringBootConfiguration`, **`@EnableAutoConfiguration`** và **`@ComponentScan`**. **Starter** chỉ mang thư viện vào; **auto-configuration** quyết định tạo bean gì dựa trên classpath.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> C["@SpringBootConfiguration"]
  A --> E["@EnableAutoConfiguration"]
  A --> S["@ComponentScan<br/>package chính trở xuống"]
  T["Starter: mang thư viện"] -->|"có trên classpath"| E
  E -->|"tạo bean"| B["DataSource, Tomcat..."]
```




**3 ý phải nói:**

1. Ba annotation gộp thành một.
2. Starter mang thư viện, auto-config tạo bean.
3. Đổi Tomcat sang Jetty bằng cách đổi starter.

## 1. Starter khác auto-configuration ở đâu?

Giống mua bộ nguyên liệu nấu lẩu (starter) và đầu bếp nhìn nguyên liệu để biết nấu món gì (auto-config).

| | Starter | Auto-configuration |
|---|---|---|
| Là gì | File pom gom dependency | Class có điều kiện |
| Việc | Mang thư viện vào classpath | Tạo bean nếu điều kiện khớp |
| Ví dụ | `spring-boot-starter-webmvc` (Boot 3: `spring-boot-starter-web`) | Tạo `DispatcherServlet`, Tomcat |

## 2. Đổi Tomcat sang Jetty thế nào?

Loại `spring-boot-starter-tomcat`, thêm `spring-boot-starter-jetty`:

```xml
<artifactId>spring-boot-starter-webmvc</artifactId>
<exclusions><exclusion>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-tomcat</artifactId>
</exclusion></exclusions>
```

Auto-config thấy Jetty trên classpath nên tạo Jetty server.

## 3. Tuỳ biến hay gặp?

- `server.port=8081` (0 là port ngẫu nhiên).
- `spring.main.web-application-type=none` cho app không cần web server.
- Tắt một auto-config: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`.

## Câu hỏi nối tiếp

- **Biết auto-config nào bật?** Chạy `--debug`.
- **Vì sao không cần ghi version?** BOM của Spring Boot quản lý version.
- **Bẫy:** "Starter chứa cấu hình." Starter gần như chỉ là file pom.
