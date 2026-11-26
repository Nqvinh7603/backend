---
title: "@SpringBootApplication gồm những gì? Starter khác auto-configuration thế nào?"
level: junior
access: free
order: 70
tags: [spring-boot, starter, auto-configuration]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, spring-boot-property-precedence-configurationproperties, custom-spring-boot-starter-auto-configuration]
---

## Trả lời ngắn

`@SpringBootApplication` gộp ba annotation: `@SpringBootConfiguration` (một `@Configuration`), `@EnableAutoConfiguration` (bật auto-configuration) và `@ComponentScan` (quét package của class chính trở xuống). Starter chỉ là một dependency gom sẵn thư viện tương thích, ví dụ `spring-boot-starter-web` kéo Spring MVC, Jackson, Tomcat. Auto-configuration là code cấu hình bean dựa trên những gì có trên classpath; starter mang thư viện vào, auto-configuration quyết định tạo bean gì.

## Giải thích sâu

Vì `@ComponentScan` quét từ package của class chính, đặt class `main` ở package gốc (ví dụ `com.acme.shop`). Đặt nó trong package con là nguyên nhân hay gặp của lỗi "bean not found".

Các tình huống tuỳ biến hay gặp:

```properties
server.port=8081                     # đổi port; 0 = port ngẫu nhiên (hữu ích cho test)
spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
spring.main.web-application-type=none   # chạy app không có web server (batch, consumer)
```

Hoặc tắt bằng code: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`.

Đổi Tomcat sang Jetty: loại `spring-boot-starter-tomcat` khỏi starter web rồi thêm `spring-boot-starter-jetty`. Auto-configuration thấy class Jetty trên classpath và không còn Tomcat, nên tạo Jetty server factory.

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
  <exclusions><exclusion>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-tomcat</artifactId>
  </exclusion></exclusions>
</dependency>
```

Version các thư viện trong starter được quản lý bởi `spring-boot-dependencies` (BOM), nên thường không cần ghi version, và nên tránh tự ghi đè trừ khi có lý do.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: muốn biết auto-config nào đã bật/tắt và vì sao, chạy với `--debug` để xem condition evaluation report.
- Ý ghi điểm: giải thích rằng không có web dependency thì Boot tự chọn `NONE`; `web-application-type` chỉ ép buộc.
- Biết `spring-boot-starter-webflux` dùng Netty và không nên trộn với starter web trừ khi hiểu Boot sẽ chọn MVC.
- **Hiểu lầm thường gặp:** "starter chứa cấu hình". Starter gần như chỉ là file pom; logic nằm trong module autoconfigure.
