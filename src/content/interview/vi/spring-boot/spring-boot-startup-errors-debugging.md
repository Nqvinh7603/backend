---
title: "Ứng dụng Spring Boot không khởi động hoặc lỗi chỉ xảy ra trên staging: bạn điều tra thế nào?"
level: mid
access: pro
order: 290
subtopic: boot-config
tier: extended
tags: [debugging, startup, troubleshooting]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, gio-hang-va-dat-hang-spring]
related: [jpa-lazyinitializationexception-osiv, spring-boot-property-precedence-configurationproperties, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "Code biên dịch được nhưng lúc chạy ném `NoSuchMethodError` từ một thư viện. Nguyên nhân hay gặp nhất là gì?"
  options:
    - "Xung đột version: classpath có bản jar khác bản lúc biên dịch"
    - "Thiếu `@Component` nên Spring không tạo được bean"
    - "Port 8080 đang bị một process khác chiếm"
    - "Method đó là `private` nên Spring không gọi được qua proxy"
  answer: 0
  why: "`NoSuchMethodError` nghĩa là class lúc chạy thiếu method mà code đã biên dịch dựa vào, thường do hai version của cùng thư viện. Xem dependency tree; thiếu bean thì báo lỗi khác."
  wrong:
    - "Thiếu bean thì lỗi lúc khởi động là `NoSuchBeanDefinitionException`, không phải `NoSuchMethodError` từ thư viện."
    - "Port bị chiếm thì web server không khởi động được và báo port đang được dùng. Không liên quan tới method của class nào."
    - "Proxy chỉ đơn giản không chặn method `private`. `NoSuchMethodError` là JVM không tìm thấy method trong class đang nạp."
---

## Trả lời ngắn

Đọc khối `APPLICATION FAILED TO START` và `Caused by` cuối cùng để tìm nguyên nhân gốc. Lỗi chỉ có trên staging thì so config, version, dữ liệu với máy mình.

```mermaid
flowchart TD
  E["App không khởi động"] --> C["Đọc Caused by sâu nhất"]
  C -->|"không thấy bean"| B["Scan, annotation, điều kiện"]
  C -->|"NoSuchMethodError"| V["Xem dependency tree"]
  S["Lỗi chỉ ở staging"] --> D["Thu bằng chứng, so khác biệt"]
  D --> R["Tái hiện rồi sửa"]
```

**3 ý phải nói:**

1. Đọc `Caused by` cuối cùng.
2. `NoSuchMethodError` là xung đột version.
3. Staging: thu bằng chứng, so khác biệt, tái hiện.

## 1. Tìm lỗi gốc trong stack trace lúc khởi động

Stack trace lúc app chết thường có nhiều khối `Caused by` nối nhau. Khối đầu hay là `UnsatisfiedDependencyException`, chỉ cho biết bean nào tạo không được. Khối cuối mới ghi lý do. Với lỗi quen, Spring Boot còn in riêng `Description` và `Action`:

| Dòng trong log | Nguyên nhân |
|---|---|
| `Port 8080 was already in use` | Còn instance cũ đang chạy |
| `required a bean of type X that could not be found` | Class ngoài phạm vi scan, thiếu annotation |
| `NoSuchMethodError` | Hai version cùng một thư viện |

## 2. `NoSuchMethodError` khi classpath có hai version

Code biên dịch với bản mới của thư viện, nhưng lúc chạy JVM lại nạp bản cũ chưa có method đó. Chạy `mvn dependency:tree -Dverbose` để xem dependency nào kéo bản cũ vào. Cách sửa bền là để BOM của Spring Boot chọn version, bỏ các version tự ghi tay trong `pom.xml`.

## 3. Tái hiện lỗi chỉ có trên staging

1. Lấy log theo `traceId`, ghi lại thời điểm và tần suất lỗi.
2. So profile, biến môi trường, version, timezone và dữ liệu. `/actuator/env` cho biết giá trị đến từ nguồn nào, còn bản thân giá trị mặc định bị che.
3. Chạy đúng image Docker đó với config staging, thấy lỗi rồi mới sửa.

## Câu hỏi nối tiếp

- **Boot có gợi ý cách sửa không?** Có, mục `Action:` ngay dưới phần mô tả lỗi.
- **Lỗi chỉ xuất hiện khi chạy nhiều instance?** Thường do cache nằm trong bộ nhớ từng instance, hoặc job chạy trùng.
- **Bẫy:** Dừng ở dòng exception đầu tiên thì dễ sửa nhầm bean, vì dòng đó thường chỉ bọc lỗi thật bên dưới.
