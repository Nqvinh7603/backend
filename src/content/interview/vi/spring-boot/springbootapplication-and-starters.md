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

`@SpringBootApplication` gộp `@SpringBootConfiguration`, `@EnableAutoConfiguration` và `@ComponentScan`. Starter chỉ mang thư viện vào; auto-configuration nhìn classpath để quyết định tạo bean gì.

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

## 1. `@SpringBootApplication` quét từ package của class chính

Đặt `ShopApplication` ở `com.shop` thì `@ComponentScan` tìm thấy `com.shop.order.OrderService`, còn class nằm ở `com.payment` không thành bean. Hai annotation còn lại: `@SpringBootConfiguration` cho phép khai báo `@Bean` ngay trong class chính, `@EnableAutoConfiguration` bật việc tạo bean theo classpath.

## 2. Starter kéo thư viện về, auto-configuration tạo bean

`spring-boot-starter-webmvc` (Boot 3 tên là `spring-boot-starter-web`) gần như chỉ là một file pom, kéo Spring MVC, Jackson và Tomcat về. Việc tạo `DispatcherServlet` và khởi động Tomcat do các class auto-configuration làm. Mỗi class có điều kiện kèm theo, ví dụ chỉ chạy khi thấy Tomcat trên classpath.

## 3. Thay Tomcat bằng Jetty trong `pom.xml`

Vì server được chọn theo classpath, bạn loại Tomcat khỏi starter web:

```xml
<artifactId>spring-boot-starter-webmvc</artifactId>
<exclusions><exclusion>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-tomcat</artifactId>
</exclusion></exclusions>
```

Sau đó thêm dependency `spring-boot-starter-jetty`. Lần khởi động sau, auto-config thấy Jetty và tự dựng Jetty server. Boot không có annotation hay property nào để chọn server.

## 4. Các tuỳ chỉnh hay dùng khi khởi động

- `server.port=8081` đổi port, giá trị 0 là port ngẫu nhiên.
- `spring.main.web-application-type=none` cho app không cần web server.
- `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)` tắt một auto-config.

## Câu hỏi nối tiếp

- **Làm sao biết auto-config nào đang bật?** Chạy app với `--debug`, log in ra từng auto-config kèm lý do bật hoặc không bật.
- **Vì sao không cần ghi version cho starter?** BOM của Spring Boot quản lý version.
- **Bẫy:** Nhiều người mở starter ra tìm chỗ cấu hình Tomcat và không thấy gì. Code đó nằm ở auto-configuration, starter chỉ khai báo dependency.
