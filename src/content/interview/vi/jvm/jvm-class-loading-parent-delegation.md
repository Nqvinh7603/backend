---
title: "Một class được nạp như thế nào? Parent delegation model là gì và vì sao cần nó?"
level: mid
access: free
order: 140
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
  wrong:
    - "Khác package thì tên đầy đủ đã khác, mà đề nói hai tên giống hệt."
    - "Type erasure chỉ bỏ tham số generic, như `Order` trong `List<Order>`. Bản thân class `Order` vẫn còn lúc chạy."
    - "JVM chạy static block trước khi tạo object đầu tiên. Lỗi ở bước đó báo `ExceptionInInitializerError`, không phải lỗi cast."
---

## Trả lời ngắn

Class được **nạp lần đầu khi dùng tới**. **Parent delegation**: classloader **hỏi cha trước**, nên class lõi như `String` luôn do JDK nạp, không bị thay thế.

```mermaid
flowchart TD
  A["Application loader<br/>cần class X"] -->|"hỏi cha trước"| P["Platform loader"]
  P -->|"hỏi cha trước"| B["Bootstrap loader<br/>java.base"]
  B -->|"có: class lõi"| S["Nạp từ JDK"]
  B -->|"không có"| C["Loader con tự nạp<br/>từ classpath"]
```



**3 ý phải nói:**

1. Nạp, kiểm tra, chạy static block một lần.
2. Hỏi cha trước để bảo vệ class lõi.
3. Danh tính class = tên + classloader.

## 1. Delegation hoạt động thế nào?

Giống xin giấy tờ: nhân viên hỏi cấp trên trước, cấp trên không có mới tự làm.

- **Bootstrap** nạp class lõi (`java.base`).
- **Platform** nạp phần mở rộng của JDK.
- **Application** nạp class của bạn từ classpath.

Tomcat cố ý làm ngược (con trước) để mỗi webapp dùng version thư viện riêng.

## 2. Static block chạy khi nào?

Đúng **một lần**, lần đầu class được dùng thật: `new`, gọi static method, đọc static field (không phải hằng), `Class.forName`.

```java
class Config { static { System.out.println("init"); } }
new Config();   // in "init"
new Config();   // không in nữa
```

## 3. Vì sao `Order cannot be cast to Order`?

JVM nhận diện class bằng **(tên đầy đủ, classloader nạp nó)**. Hai loader cùng nạp `com.acme.Order` tạo ra **hai kiểu khác nhau**.

- Hay gặp: JAR nằm cả trong webapp lẫn `tomcat/lib`; DevTools restart.
- Debug: in `obj.getClass().getClassLoader()` ở hai phía.
- Sửa: bỏ JAR trùng, để class dùng chung ở loader cha.

## Câu hỏi nối tiếp

- **`ClassNotFoundException` khác `NoClassDefFoundError`?** Cái đầu: nạp động không thấy class; cái sau: lúc compile có, lúc chạy thiếu hoặc static init từng lỗi.
- **Đọc `static final int X = 5` có chạy static block không?** Không, compiler đã chép hằng vào chỗ dùng.
- **Bẫy:** "Mọi class được nạp hết lúc khởi động." JVM nạp khi cần; `-verbose:class` cho thấy class nào nạp lúc nào.
