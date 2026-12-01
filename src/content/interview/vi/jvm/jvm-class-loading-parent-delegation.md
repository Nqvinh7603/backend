---
title: "Một class được nạp như thế nào? Parent delegation model là gì và vì sao cần nó?"
level: mid
access: pro
order: 120
subtopic: jvm-internals
tags: [classloader, class-loading]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-runtime-memory-areas, java-outofmemoryerror-types-memory-leak]
quiz:
  question: "Trong Tomcat gặp `ClassCastException: Order cannot be cast to Order`, cùng một tên đầy đủ. Vì sao?"
  options:
    - "Hai class `Order` nằm ở hai package khác nhau"
    - "Class được xác định bằng tên + classloader, nên đây là hai class"
    - "Type erasure làm mất thông tin kiểu của `Order` lúc chạy"
    - "Static block của `Order` chưa chạy nên chưa khởi tạo xong"
  answer: 1
  why: "JVM nhận diện class bằng tên đầy đủ cộng classloader đã nạp nó. Tomcat dùng child-first cho mỗi webapp, nên cùng một class nạp ở hai nơi sẽ thành hai kiểu không cast được."
---

## Trả lời ngắn

Class được **nạp lười** lần đầu được dùng, qua ba pha **loading → linking → initialization**. **Parent delegation**: classloader **hỏi cha trước** rồi mới tự nạp, để class lõi như `java.lang.String` **luôn do bootstrap loader nạp**, không bị thay thế hay nạp trùng.

```mermaid
flowchart TD
  A["Application loader<br/>cần class X"] -->|"hỏi cha trước"| P["Platform loader"]
  P -->|"hỏi cha trước"| B["Bootstrap loader<br/>java.base"]
  B -->|"có: class lõi"| S["Nạp từ JDK"]
  B -->|"không có"| C["Loader con tự nạp<br/>từ classpath"]
```

**3 ý phải nói:**

1. **Nạp lười**: **loading** (đọc bytecode) → **linking** (verify, prepare, resolve) → **initialization** (static block, chạy một lần).
2. **Delegation** hỏi cha trước, **bảo vệ class lõi**; Tomcat (child-first) và SPI như JDBC phá nó có chủ đích.
3. **Danh tính class = tên + classloader**, nên mới có lỗi `Order cannot be cast to Order`.

## 1. Ba pha nạp class gồm gì?

- **Loading**: classloader tìm và đọc bytecode, tạo object `Class`.
- **Linking**:
  - verify: kiểm tra bytecode hợp lệ;
  - prepare: cấp phát static field với giá trị mặc định;
  - resolve: đổi tham chiếu ký hiệu thành tham chiếu thật.
- **Initialization**: chạy `<clinit>`, tức gán giá trị static và static block.

## 2. Static block chạy khi nào?

Đúng **một lần**, khi class được khởi tạo lần đầu:
- `new`;
- gọi static method;
- đọc static field **không phải** hằng compile-time;
- `Class.forName(name)`.

`loader.loadClass(name)` chỉ nạp, **chưa** chạy static block.

## 3. Phân cấp và delegation trông thế nào?

**Bootstrap** (`java.base`) → **Platform** → **Application** (classpath) → loader tự tạo (Tomcat webapp, plugin).

Phá delegation có chủ đích:
- **Tomcat** nạp class của webapp trước (child-first) để mỗi app dùng version thư viện riêng.
- **SPI như JDBC** dùng thread context classloader để class lõi gọi được implementation ở classpath.

## 4. Vì sao `Order cannot be cast to Order`?

Danh tính class lúc chạy là **(tên đầy đủ, classloader nạp nó)**. Hai loader cùng nạp `com.acme.Order` tạo ra **hai kiểu khác nhau**.

- **Hay gặp**: JAR nằm cả trong `WEB-INF/lib` lẫn `tomcat/lib`; Spring Boot DevTools (restart classloader) với object lấy từ cache dùng chung; hệ thống plugin; deserialize trong loader khác.
- **Debug**: log `obj.getClass().getClassLoader()` ở hai phía.
- **Sửa**: đặt class dùng chung ở loader cha, bỏ JAR trùng.

## 5. `ClassNotFoundException` khác `NoClassDefFoundError` ra sao?

| Tiêu chí | `ClassNotFoundException` | `NoClassDefFoundError` |
|---|---|---|
| Loại | checked exception | `Error` |
| Khi nào | nạp động (`Class.forName`, `loadClass`) không thấy | có lúc compile, thiếu lúc chạy, hoặc static init từng lỗi |
| Xử lý | kiểm tra tên, dependency, classpath | `mvn dependency:tree` tìm xung đột version; tìm `ExceptionInInitializerError` đầu tiên trong log |

## Câu hỏi nối tiếp

- **Đọc `static final int X = 5` có kích hoạt init không?** Không, compiler inline hằng vào nơi dùng.
- **Static init lỗi một lần thì sao?** Class bị đánh dấu hỏng; mọi lần dùng sau ném `NoClassDefFoundError: Could not initialize class`.
- **Bẫy:** "Class được nạp hết khi khởi động." JVM nạp lười; `-verbose:class` cho thấy class nào nạp lúc nào.
