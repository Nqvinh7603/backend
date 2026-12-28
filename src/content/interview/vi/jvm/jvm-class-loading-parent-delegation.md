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

JVM nạp class khi code cần tới nó. Theo parent delegation, classloader hỏi loader cha trước rồi mới tự tìm, nên class lõi như `String` luôn lấy từ JDK.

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

## 1. Thứ tự tìm class theo parent delegation

Lần đầu chạy tới `new Order()`, JVM giao tên class cho application loader. Loader này hỏi platform loader, platform loader hỏi bootstrap, nơi giữ class lõi trong `java.base`. Không ai có `Order`, lúc đó nó mới tìm trong classpath của bạn.

Nhờ vậy, một file `java/lang/String.class` lạ trong classpath không thay được `String` của JDK. Tomcat đảo thứ tự cho từng webapp, tìm trong `WEB-INF` trước, để hai app dùng được hai version của cùng một thư viện. Class của JDK thì vẫn lấy từ JDK.

## 2. Static block chỉ chạy một lần

```java
class Config { static { System.out.println("init"); } }
new Config();   // in "init"
new Config();   // không in nữa
```

Static block chạy ở lần dùng thật đầu tiên. Gọi static method, đọc static field không phải hằng, hay `Class.forName("Config")` cũng tính là dùng.

## 3. `ClassCastException` do hai classloader nạp trùng class

Lỗi này xuất hiện khi hai loader cùng nạp `com.acme.Order`. JVM phân biệt class theo tên đầy đủ kèm loader đã nạp, nên với nó đây là hai kiểu khác nhau.

In `getClassLoader()` của class ở hai phía là thấy. Nguyên nhân thường là một JAR nằm cả trong webapp lẫn `tomcat/lib`, bỏ một bản là hết. Ở máy dev, DevTools restart cũng gây lỗi này.

## Câu hỏi nối tiếp

- **`ClassNotFoundException` khác `NoClassDefFoundError`?** Cái đầu: nạp theo tên mà không thấy. Cái sau: lúc compile có, lúc chạy thiếu, hoặc static block từng lỗi.
- **Đọc `static final int X = 5` có chạy static block không?** Không, compiler đã chép số 5 vào chỗ dùng.
- **Bẫy:** Tưởng mọi class được nạp lúc khởi động thì thấy app lên là yên tâm, nhưng JAR thiếu có thể tới request đầu tiên mới lộ. Xem thứ tự nạp bằng `-verbose:class`.
