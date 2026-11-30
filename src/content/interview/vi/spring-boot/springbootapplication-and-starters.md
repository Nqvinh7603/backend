---
title: "@SpringBootApplication gồm những gì? Starter khác auto-configuration thế nào?"
level: junior
access: free
order: 310
subtopic: boot-config
tags: [spring-boot, starter, auto-configuration]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, spring-boot-property-precedence-configurationproperties, custom-spring-boot-starter-auto-configuration]
---

## Trả lời ngắn

**`@SpringBootApplication`** gộp ba annotation: `@SpringBootConfiguration` (một `@Configuration`), `@EnableAutoConfiguration` (bật auto-config) và `@ComponentScan` (quét **package của class chính trở xuống**). **Starter** chỉ là dependency gom sẵn thư viện tương thích. **Auto-configuration** là code tạo bean dựa trên classpath: starter mang thư viện vào, auto-config quyết định tạo bean gì.

## 1. Vì sao class `main` phải ở package gốc?

`@ComponentScan` quét từ package của class chính trở xuống. Đặt `main` ở `com.acme.shop.app` thì các bean ở `com.acme.shop.order` **không được quét**: lỗi "bean not found" hay gặp nhất.

## 2. Starter khác auto-configuration ở đâu?

| Tiêu chí | Starter | Auto-configuration |
|---|---|---|
| Là gì | File pom gom dependency | Class `@AutoConfiguration` có điều kiện |
| Việc | Mang thư viện vào classpath | Tạo bean nếu điều kiện khớp |
| Ví dụ | `spring-boot-starter-web` kéo Spring MVC, Jackson, Tomcat | Tạo `DispatcherServlet`, Tomcat server factory |

Version các thư viện do BOM `spring-boot-dependencies` quản lý, nên thường không cần ghi version.

## 3. Tuỳ biến hay gặp?

```properties
server.port=8081                          # 0 = port ngẫu nhiên, hữu ích cho test
spring.main.web-application-type=none     # app không web server (batch, consumer)
```

Tắt một auto-config: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`, hoặc property `spring.autoconfigure.exclude`.

## 4. Đổi Tomcat sang Jetty thế nào?

Loại `spring-boot-starter-tomcat` khỏi starter web, thêm `spring-boot-starter-jetty`:

```xml
<artifactId>spring-boot-starter-web</artifactId>
<exclusions><exclusion>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-tomcat</artifactId>
</exclusion></exclusions>
```

Auto-config thấy Jetty trên classpath và không còn Tomcat, nên tạo Jetty server.

## Tóm tắt

- `@SpringBootApplication` = configuration + auto-config + component scan.
- Đặt class `main` ở package gốc.
- Starter mang thư viện vào; auto-config tạo bean.
- Đổi server bằng cách đổi starter.

## Câu hỏi nối tiếp

- **Biết auto-config nào bật và vì sao?** Chạy `--debug` để xem condition evaluation report.
- **Không có web dependency thì sao?** Boot tự chọn `NONE`; `web-application-type` chỉ để ép.
- **Trộn starter web và webflux?** Boot chọn MVC; chỉ trộn khi hiểu rõ điều đó.
- **Bẫy:** "Starter chứa cấu hình." Starter gần như chỉ là file pom; logic nằm trong module autoconfigure.

::::deep[Thay đổi ở Spring Boot 4]
Spring Boot 4 chia auto-config thành nhiều module nhỏ theo công nghệ, nên một số class đổi package (ví dụ `DataSourceAutoConfiguration` giờ nằm trong module `spring-boot-jdbc`, package `org.springframework.boot.jdbc.autoconfigure`). Dùng `exclude = X.class` thay vì chuỗi tên đầy đủ thì IDE tự báo khi tên đổi. Boot 4 cũng bỏ hỗ trợ Undertow; Tomcat và Jetty vẫn còn.
::::
