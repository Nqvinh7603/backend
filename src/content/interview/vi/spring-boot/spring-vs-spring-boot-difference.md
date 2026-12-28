---
title: "Spring và Spring Boot khác nhau thế nào?"
level: junior
access: pro
order: 210
subtopic: boot-config
tags: [spring-boot, spring-framework, starter]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "App Spring Boot có `spring-boot-starter-data-jpa`. Bạn tự khai báo một bean `DataSource`. Chuyện gì xảy ra?"
  options:
    - "Lỗi khởi động vì có hai `DataSource`"
    - "Boot dùng `DataSource` của bạn và không tạo cái mặc định"
    - "Boot bỏ qua bean của bạn, vẫn dùng cái tạo từ `application.yml`"
    - "Phải bỏ Spring Boot, quay về Spring thuần mới tự cấu hình được"
  answer: 1
  why: "Auto-configuration chỉ tạo bean mặc định khi bạn chưa khai báo bean cùng loại. Bạn tự khai báo thì Boot lùi lại. Boot là lớp cấu hình sẵn trên Spring, mọi thứ vẫn ghi đè được."
  wrong:
    - "Bean mặc định có điều kiện `@ConditionalOnMissingBean`, nên nó không được tạo khi bạn đã có bean của mình."
    - "Ngược lại: bean bạn khai báo được ưu tiên, cấu hình mặc định lùi lại."
    - "Boot chạy trên Spring, bạn vẫn khai báo bean như Spring thuần. Không cần bỏ Boot."
---

## Trả lời ngắn

Spring Framework là phần lõi: IoC, DI, AOP, MVC. Spring Boot chạy trên Spring và lo phần cấu hình sẵn: starter, auto-configuration, server nhúng.

| | Spring Framework | Spring Boot |
|---|---|---|
| Cấu hình | Tự khai báo từng bean | Auto-configuration |
| Dependency | Tự chọn thư viện và version | Starter |
| Chạy app | Đóng WAR, deploy lên server | `java -jar`, Tomcat nhúng |

**3 ý phải nói:**

1. Boot chạy trên Spring, không thay Spring.
2. Starter và auto-configuration giảm cấu hình.
3. Server nhúng, chạy bằng `java -jar`.

## 1. Cấu hình một REST API bằng Spring thuần và bằng Boot

Để có một endpoint trả JSON bằng Spring thuần, bạn chọn version cho từng thư viện, khai báo `DispatcherServlet`, `DataSource`, `TransactionManager`, đóng file WAR rồi deploy lên một Tomcat cài sẵn. Với Boot, phần khởi động chỉ còn class này:

```java
@SpringBootApplication
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

Địa chỉ và tài khoản DB điền trong `application.yml`. Controller, `@Service`, `@Transactional` viết y như Spring thuần, vì bên dưới vẫn là Spring.

## 2. Starter và auto-configuration làm thay phần cấu hình

Starter là một dependency kéo về cả nhóm thư viện đã khớp version. Khi app khởi động, auto-configuration nhìn classpath rồi tạo bean mặc định: có Spring MVC thì tạo `DispatcherServlet`, có thư viện JDBC thì tạo `DataSource`. Tomcat được đóng luôn trong file jar. Cần health check và metrics thì thêm starter Actuator.

## 3. Tự khai báo `DataSource` thì Boot không tạo cái mặc định

Bean mặc định của Boot gắn `@ConditionalOnMissingBean`, nên chỉ được tạo khi bạn chưa có bean cùng loại. Nếu chỉ muốn đổi URL hay kích thước pool thì sửa property là đủ.

## Câu hỏi nối tiếp

- **Không dùng Boot có viết được app Spring không?** Được, nhưng bạn tự lo cấu hình, version và server.
- **Boot 3 và Boot 4 cần gì?** Java 17 trở lên và package `jakarta.*`. Boot 4 chạy trên Spring Framework 7.
- **Bẫy:** Nói Boot thay thế Spring là lộ ngay chưa nắm phần lõi, vì IoC, DI và transaction trong app Boot đều do Spring Framework làm.
