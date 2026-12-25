---
title: "Spring profile là gì? Cấu hình riêng cho dev, staging, prod thế nào?"
level: junior
access: pro
order: 230
subtopic: boot-config
tags: [profiles, configuration, environment]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-property-precedence-configurationproperties, springbootapplication-and-starters]
quiz:
  question: "`application.yml` có `server.port: 8080` và `app.name: shop`. `application-prod.yml` chỉ có `server.port: 80`. Chạy với profile `prod` thì giá trị là gì?"
  options:
    - "Port 8080, `app.name` là shop: file chung luôn thắng"
    - "Port 80, `app.name` không có: file profile thay hẳn file chung"
    - "Port 80, `app.name` là shop"
    - "Lỗi khởi động vì `server.port` khai báo hai lần"
  answer: 2
  why: "Boot đọc `application.yml` trước, rồi file của profile đang bật ghi đè lên những key trùng. Key không trùng vẫn lấy từ file chung."
  wrong:
    - "File của profile được đọc sau và thắng file chung ở những key trùng."
    - "File profile chỉ ghi đè key trùng. `app.name` vẫn lấy từ `application.yml`."
    - "Khai báo cùng key ở hai file là cách dùng bình thường của profile, không phải lỗi."
---

## Trả lời ngắn

**Profile** là tên một môi trường (`dev`, `prod`). Boot đọc `application.yml` trước, rồi `application-{profile}.yml` của profile đang bật **ghi đè** lên. Bật bằng `spring.profiles.active`.

| File | Được đọc khi |
|---|---|
| `application.yml` | Luôn luôn |
| `application-dev.yml` | Bật profile `dev` |
| `application-prod.yml` | Bật profile `prod` |

**3 ý phải nói:**

1. Mỗi môi trường một file `application-{profile}.yml`.
2. File profile ghi đè key trùng của file chung.
3. Bật bằng `spring.profiles.active` hoặc biến môi trường.

## 1. Bật profile bằng cách nào?

```bash
java -jar app.jar --spring.profiles.active=prod
export SPRING_PROFILES_ACTIVE=prod
```

Không bật gì thì Spring dùng profile tên `default`.

## 2. `@Profile` dùng để làm gì?

Bean chỉ được tạo khi profile khớp.

```java
@Service @Profile("dev")
class FakeEmailSender implements EmailSender { }

@Service @Profile("!dev")
class SesEmailSender implements EmailSender { }
```

## 3. Secret để ở đâu?

Không commit password vào `application-prod.yml`. Để placeholder `${DB_PASSWORD}` rồi truyền qua biến môi trường hoặc secret manager.

## Câu hỏi nối tiếp

- **Bật nhiều profile được không?** Được: `prod,metrics`; trùng key thì profile đứng sau thắng.
- **Test dùng profile nào?** Thêm `@ActiveProfiles("test")` trên class test.
- **Bẫy:** "File profile thay hẳn `application.yml`." Nó chỉ ghi đè key trùng; key còn lại vẫn lấy từ file chung.
