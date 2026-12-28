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

Profile là tên một môi trường, như `dev` hay `prod`. Boot đọc `application.yml` trước, rồi lấy `application-{profile}.yml` của profile đang bật ghi đè lên. Bật bằng `spring.profiles.active`.

| File | Được đọc khi |
|---|---|
| `application.yml` | Luôn luôn |
| `application-dev.yml` | Bật profile `dev` |
| `application-prod.yml` | Bật profile `prod` |

**3 ý phải nói:**

1. Mỗi môi trường một file `application-{profile}.yml`.
2. File profile ghi đè key trùng của file chung.
3. Bật bằng `spring.profiles.active` hoặc biến môi trường.

## 1. Bật profile `prod` và kiểm lại trong log

Dòng log `No active profile set, falling back to 1 default profile: "default"` trên server prod nghĩa là app đang chạy mà không đọc `application-prod.yml`. Truyền tên profile bằng một trong hai cách:

```bash
java -jar app.jar --spring.profiles.active=prod
export SPRING_PROFILES_ACTIVE=prod
```

Chạy đúng thì log đổi thành `The following 1 profile is active: "prod"`. Với Docker hay Kubernetes, biến môi trường tiện hơn vì cùng một image dùng được cho mọi môi trường.

## 2. `application-prod.yml` chỉ chứa key cần khác

File chung có `server.port: 8080` và `app.name: shop`, file prod chỉ có `server.port: 80`. Bật `prod` thì app chạy ở port 80 và `app.name` vẫn là `shop`. Vì vậy đừng chép cả file chung sang từng môi trường, sau này sửa một chỗ sẽ quên chỗ kia.

Password thì không commit vào file nào cả. Để `${DB_PASSWORD}` trong file, giá trị truyền qua biến môi trường hoặc secret manager.

## 3. `@Profile` đổi bean theo môi trường

Có lúc cần khác cả code, ví dụ máy dev không được gửi email thật:

```java
@Service @Profile("dev")
class FakeEmailSender implements EmailSender { }

@Service @Profile("!dev")
class SesEmailSender implements EmailSender { }
```

Spring chỉ tạo bean có profile khớp. `!dev` nghĩa là mọi trường hợp không bật `dev`.

## Câu hỏi nối tiếp

- **Bật nhiều profile được không?** Được: `prod,metrics`; trùng key thì profile đứng sau thắng.
- **Test dùng profile nào?** Thêm `@ActiveProfiles("test")` trên class test.
- **Bẫy:** Xoá một key khỏi `application-prod.yml` không làm key đó biến mất. Prod sẽ lấy giá trị trong file chung, có khi là giá trị dành cho máy dev.
