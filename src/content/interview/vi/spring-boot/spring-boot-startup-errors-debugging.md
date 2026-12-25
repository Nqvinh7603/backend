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

Đọc **"Caused by" sâu nhất** và khối **`APPLICATION FAILED TO START`**: đó là nguyên nhân gốc. Lỗi chỉ có trên staging thì **so sánh có hệ thống** config, dữ liệu, version.

```mermaid
flowchart TD
  E["App không khởi động"] --> C["Đọc Caused by sâu nhất"]
  C -->|"không thấy bean"| B["Scan, annotation, điều kiện"]
  C -->|"NoSuchMethodError"| V["Xem dependency tree"]
  S["Lỗi chỉ ở staging"] --> D["Thu bằng chứng, so khác biệt"]
  D --> R["Tái hiện rồi sửa"]
```




**3 ý phải nói:**

1. Đọc "Caused by" cuối cùng.
2. `NoSuchMethodError` là xung đột version.
3. Staging: thu bằng chứng, so khác biệt, tái hiện.

## 1. Lỗi khởi động hay gặp?

Giống xe không nổ máy: đèn báo đầu tiên chỉ nói "có lỗi", phải lần xuống tận gốc mới biết hết xăng hay hỏng bugi.

| Triệu chứng | Nguyên nhân |
|---|---|
| `Port 8080 was already in use` | Còn instance cũ đang chạy |
| `required a bean of type X that could not be found` | Class ngoài phạm vi scan, thiếu annotation |
| `NoSuchMethodError` | Hai version cùng một thư viện |

## 2. Code biên dịch được mà vẫn `NoSuchMethodError`?

Classpath lúc chạy **khác** lúc biên dịch: có hai version một thư viện, bản cũ thắng. Xem `mvn dependency:tree -Dverbose`, và để **BOM của Spring Boot** quản lý version.

## 3. Lỗi chỉ có trên staging thì làm sao?

1. **Thu bằng chứng**: log có `traceId`, thời điểm, tần suất.
2. **So khác biệt**: profile, biến môi trường (`/actuator/env`), version, dữ liệu thật, timezone.
3. **Tái hiện**: cùng image Docker với config staging.

## Câu hỏi nối tiếp

- **Boot có gợi ý cách sửa không?** Có, mục "Action:" ngay dưới lỗi.
- **Lỗi chỉ khi chạy nhiều instance?** Thường do cache trong bộ nhớ hoặc job chạy trùng.
- **Bẫy:** "Đọc dòng exception đầu tiên là đủ." Dòng đầu thường chỉ là lỗi bọc ngoài.
