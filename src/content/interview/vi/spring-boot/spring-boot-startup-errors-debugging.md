---
title: "Ứng dụng Spring Boot không khởi động hoặc lỗi chỉ xảy ra trên staging: bạn điều tra thế nào?"
level: mid
access: pro
order: 300
tags: [debugging, startup, troubleshooting]
posts: [loi-thuong-gap-spring-boot-va-cach-debug, gio-hang-va-dat-hang-spring]
related: [jpa-lazyinitializationexception-osiv, spring-boot-property-precedence-configurationproperties, spring-boot-auto-configuration-how-it-works]
---

## Trả lời ngắn

Đọc từ "Caused by" cuối cùng trong stack trace và phần `APPLICATION FAILED TO START` mà Boot in ra, vì đó là nguyên nhân gốc. Các lỗi khởi động phổ biến: port đã bị chiếm, không tìm thấy bean (sai package scan, thiếu annotation, điều kiện auto-config không khớp), xung đột version thư viện (`NoSuchMethodError`), và lỗi SQL do tên bảng trùng từ khoá. Với lỗi chỉ có trên staging, so sánh có hệ thống những gì khác nhau: config, dữ liệu, version, hạ tầng, tải.

## Giải thích sâu

| Triệu chứng | Nguyên nhân hay gặp | Cách xử lý |
|---|---|---|
| `Port 8080 was already in use` | Instance cũ còn chạy, app khác dùng port | `lsof -i :8080` rồi tắt, hoặc `server.port` khác |
| `required a bean of type X that could not be found` | Class nằm ngoài package của class `main`, thiếu `@Service`, bean bị `@Profile`/`@ConditionalOn...` loại | Sửa package, xem `--debug` condition report |
| `NoSuchMethodError`/`ClassNotFoundException` lúc chạy | Hai version của một thư viện, bản cũ thắng khi resolve | `mvn dependency:tree -Dverbose` hoặc `gradle dependencyInsight`; để BOM của Boot quản lý version |
| Lỗi cú pháp SQL khi tạo bảng `order`/`user` | Tên trùng từ khoá SQL | `@Table(name = "orders")` |

`NoSuchMethodError` dù code biên dịch được nghĩa là classpath lúc chạy khác lúc biên dịch: kiểm tra jar thực tế trong fat jar (`jar tf app.jar | grep lib-name`), kiểm tra dependency bị shading, và kiểm tra base image có đặt jar vào classpath không.

Lỗi chỉ có trên staging, tiếp cận theo thứ tự:

1. Thu thập bằng chứng: log có `traceId`, metric, thời điểm, tần suất. Không đoán.
2. So khác biệt: profile và biến môi trường (`/actuator/env`), version artifact (`/actuator/info`), schema và dữ liệu thật (null, unicode, khối lượng), timezone/locale, mạng (proxy, TLS, DNS), số instance (race condition, cache cục bộ).
3. Tái hiện gần nhất: chạy cùng image Docker với config staging, Testcontainers với bản sao dữ liệu đã ẩn danh.
4. Tăng quan sát tạm thời: đổi log level qua `/actuator/loggers` thay vì deploy lại.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: `failure analyzer` của Boot in gợi ý "Action:" ngay dưới lỗi; hãy đọc nó trước.
- Ý ghi điểm: lỗi chỉ xuất hiện khi chạy nhiều instance thường là state cục bộ hoặc job chạy trùng.
- Giữ môi trường đồng nhất theo 12-factor: cùng image cho mọi môi trường, chỉ config khác.
- **Hiểu lầm thường gặp:** "đọc dòng exception đầu tiên là đủ". Dòng đầu thường là lỗi bọc ngoài (`BeanCreationException`); nguyên nhân thật nằm ở "Caused by" sâu nhất.
