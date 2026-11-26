---
title: "Một class được nạp như thế nào? Parent delegation model là gì và vì sao cần nó?"
level: mid
access: pro
order: 40
tags: [classloader, class-loading]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-runtime-memory-areas, java-outofmemoryerror-types-memory-leak]
---

## Trả lời ngắn

Class được nạp lười, lần đầu được dùng, qua ba pha: **loading** (classloader tìm và đọc bytecode, tạo `Class`), **linking** (verify bytecode, prepare: cấp phát static field với giá trị mặc định, resolve tham chiếu ký hiệu) và **initialization** (chạy `<clinit>`: gán giá trị static và static block). Static block chạy đúng một lần, khi class được khởi tạo lần đầu: `new`, gọi static method, đọc static field không phải hằng compile-time, hoặc `Class.forName`. Parent delegation: classloader hỏi cha trước rồi mới tự nạp, để class lõi như `java.lang.String` luôn do bootstrap loader nạp, không bị thay thế và không bị nạp trùng.

## Giải thích sâu

Phân cấp: Bootstrap (`java.base`) → Platform → Application (classpath) → loader tự tạo (Tomcat webapp, plugin).

### ClassCastException: com.acme.Order cannot be cast to com.acme.Order
Danh tính của class ở runtime là (tên đầy đủ, classloader nạp nó). Hai loader khác nhau cùng nạp `com.acme.Order` tạo ra hai kiểu khác nhau, không cast được cho nhau. Thường gặp khi: JAR bị đặt cả trong `WEB-INF/lib` lẫn `tomcat/lib`, Spring Boot DevTools (restart classloader) với object lấy từ cache dùng chung, hệ thống plugin, hoặc deserialize trong một loader khác. Debug bằng cách log `obj.getClass().getClassLoader()` ở hai phía; sửa bằng cách để class dùng chung ở loader cha, bỏ JAR trùng.

### ClassNotFoundException vs NoClassDefFoundError
| | `ClassNotFoundException` | `NoClassDefFoundError` |
|---|---|---|
| Loại | checked exception | `Error` |
| Khi nào | nạp động (`Class.forName`, `loadClass`) không tìm thấy | class có lúc compile nhưng thiếu lúc runtime, hoặc static init từng thất bại |
| Xử lý | kiểm tra tên, dependency, classpath | `mvn dependency:tree` tìm xung đột version, tìm `ExceptionInInitializerError` đầu tiên trong log |

Phá vỡ delegation có chủ đích: Tomcat nạp class của webapp trước (child-first) để mỗi app dùng version thư viện riêng; SPI như JDBC dùng thread context classloader để class lõi gọi được implementation ở classpath.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Hằng `static final int X = 5` có kích hoạt init không?" → không, compiler inline hằng số vào nơi dùng.
- Ghi điểm: static init lỗi một lần thì class bị đánh dấu hỏng; mọi lần dùng sau ném `NoClassDefFoundError: Could not initialize class`.
- `Class.forName(name)` khởi tạo class; `loader.loadClass(name)` chỉ nạp, chưa chạy static block.
- **Hiểu lầm thường gặp:** "class được nạp hết khi khởi động". JVM nạp lười; dùng `-verbose:class` để xem class nào nạp lúc nào.
