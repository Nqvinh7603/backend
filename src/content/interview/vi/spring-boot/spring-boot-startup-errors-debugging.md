---
title: "Ứng dụng Spring Boot không khởi động hoặc lỗi chỉ xảy ra trên staging: bạn điều tra thế nào?"
level: mid
access: pro
order: 240
subtopic: boot-config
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
---

## Trả lời ngắn

Đọc **"Caused by" sâu nhất** và khối **`APPLICATION FAILED TO START`**: đó là nguyên nhân gốc. Lỗi chỉ có trên staging thì **so sánh có hệ thống** những gì khác: config, dữ liệu, version, hạ tầng, tải.

```mermaid
flowchart TD
  E["App không khởi động"] --> C["Đọc Caused by sâu nhất"]
  C -->|"không thấy bean"| B["Scan, annotation, điều kiện"]
  C -->|"NoSuchMethodError"| V["Xem dependency tree"]
  S["Lỗi chỉ ở staging"] --> D["Thu bằng chứng, so khác biệt"]
  D --> R["Tái hiện rồi sửa"]
```

**3 ý phải nói:**

1. Đọc **"Caused by" cuối cùng** và khối **`APPLICATION FAILED TO START`**; hay gặp: port bị chiếm, thiếu bean, xung đột version.
2. Không thấy bean: package scan, annotation, điều kiện; **`NoSuchMethodError`**: **xung đột version**, xem dependency tree.
3. Lỗi chỉ ở staging: **thu bằng chứng → so khác biệt → tái hiện**, không đoán mò.

## 1. Lỗi khởi động hay gặp và cách sửa?

| Triệu chứng | Nguyên nhân | Xử lý |
|---|---|---|
| `Port 8080 was already in use` | Instance cũ còn chạy | `lsof -i :8080` rồi tắt, hoặc đổi `server.port` |
| `required a bean of type X that could not be found` | Class ngoài package của class `main`, thiếu `@Service`, bị `@Profile`/điều kiện loại | Sửa package, xem condition report (`--debug`) |
| `NoSuchMethodError`/`ClassNotFoundException` | Hai version một thư viện, bản cũ thắng | `mvn dependency:tree -Dverbose`, `gradle dependencyInsight`; để BOM của Boot quản version |
| Lỗi SQL khi tạo bảng `order`/`user` | Trùng từ khoá SQL | `@Table(name = "orders")` |

## 2. Code biên dịch được mà vẫn `NoSuchMethodError`?

Classpath lúc chạy **khác** lúc biên dịch. Kiểm tra:

- Jar thật trong fat jar: `jar tf app.jar | grep lib-name`.
- Dependency bị **shading** (đóng gói lại bên trong thư viện khác).
- Base image có tự thêm jar vào classpath không.

## 3. Lỗi chỉ có trên staging thì làm theo bước nào?

1. **Thu thập bằng chứng**: log có `traceId`, metric, thời điểm, tần suất. Không đoán.
2. **So khác biệt**: profile và biến môi trường (`/actuator/env`), version (`/actuator/info`), dữ liệu thật (null, unicode, khối lượng), timezone/locale, mạng (proxy, TLS, DNS), số instance.
3. **Tái hiện gần nhất**: cùng image Docker với config staging; Testcontainers với bản sao dữ liệu đã ẩn danh.
4. **Tăng quan sát tạm**: đổi log level qua `/actuator/loggers` thay vì deploy lại.

## Câu hỏi nối tiếp

- **Boot có gợi ý cách sửa không?** Có. Failure analyzer in mục "Action:" ngay dưới lỗi; đọc nó trước.
- **Lỗi chỉ hiện khi chạy nhiều instance?** Thường là state cục bộ (cache trong bộ nhớ) hoặc job chạy trùng.
- **Phòng ngừa thế nào?** Theo 12-factor: cùng image cho mọi môi trường, chỉ config khác.
- **Bẫy:** "Đọc dòng exception đầu tiên là đủ." Dòng đầu thường là lỗi bọc ngoài (`BeanCreationException`); nguyên nhân thật nằm ở "Caused by" sâu nhất.
