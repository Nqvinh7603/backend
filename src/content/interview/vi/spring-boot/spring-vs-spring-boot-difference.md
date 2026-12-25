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

**Spring Framework** là bộ khung lõi: IoC, DI, AOP, MVC. **Spring Boot** không thay Spring; nó chạy trên Spring và lo phần **cấu hình sẵn**: starter, auto-configuration, server nhúng.

| | Spring Framework | Spring Boot |
|---|---|---|
| Cấu hình | Tự khai báo từng bean | Auto-configuration |
| Dependency | Tự chọn thư viện và version | Starter |
| Chạy app | Đóng WAR, deploy lên server | `java -jar`, Tomcat nhúng |

**3 ý phải nói:**

1. Boot chạy trên Spring, không thay Spring.
2. Starter và auto-configuration giảm cấu hình.
3. Server nhúng, chạy bằng `java -jar`.

## 1. Spring Boot thêm gì?

Spring giống bộ linh kiện máy tính, Boot là máy ráp sẵn: cắm điện là chạy, vẫn thay được từng món.

- **Starter**: một dependency kéo cả nhóm thư viện đã khớp version.
- **Auto-configuration**: thấy thư viện trên classpath thì tự tạo bean mặc định.
- **Server nhúng**: Tomcat nằm trong file jar.
- **Actuator**: health, metrics có sẵn.

## 2. Khác nhau trong code thế nào?

```java
@SpringBootApplication
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

Với Spring thuần, bạn tự khai báo `DispatcherServlet`, `DataSource`, `TransactionManager`. Boot tạo sẵn, bạn chỉ điền `application.yml`.

## 3. Có ghi đè được cấu hình mặc định không?

Được. Tự khai báo bean cùng loại thì Boot **lùi lại**, hoặc đổi giá trị qua property.

## Câu hỏi nối tiếp

- **Không dùng Boot có viết được app Spring không?** Được, nhưng tự cấu hình hết.
- **Boot 3 cần gì?** Java 17 trở lên và package `jakarta.*`.
- **Bẫy:** "Spring Boot là framework khác, thay Spring." Boot chỉ là lớp cấu hình sẵn trên Spring.
