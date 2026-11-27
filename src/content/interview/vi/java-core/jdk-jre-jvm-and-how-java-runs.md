---
title: "JDK, JRE và JVM khác nhau thế nào? Một chương trình Java chạy từ source tới main ra sao?"
level: junior
access: free
order: 10
tags: [jvm, jdk, basics]
posts: [java-co-ban, hello-world-va-ba-loai-loi-java]
related: [java-compile-runtime-logic-errors, jit-compilation-and-jvm-warmup, java-lts-versions-and-distributions]
---

## Trả lời ngắn

JVM là máy ảo chạy bytecode; JRE là JVM cộng thư viện chuẩn để chạy chương trình; JDK là JRE cộng công cụ phát triển (`javac`, `jar`, `jdeps`, `jlink`…). `javac` biên dịch `.java` thành bytecode `.class`, rồi lệnh `java` khởi động JVM, nạp class và gọi `public static void main(String[] args)`. Từ Java 11 không còn bản JRE riêng, bạn cài JDK hoặc tự đóng gói runtime gọn bằng `jlink`.

## Giải thích sâu

### Từ source tới lúc chạy

1. `javac Greeting.java` tạo `Greeting.class` chứa bytecode, không phụ thuộc hệ điều hành.
2. `java Greeting` (tên class, không có đuôi `.class`) khởi động JVM. ClassLoader nạp class, bytecode verifier kiểm tra, interpreter chạy và JIT biên dịch đoạn code nóng sang mã máy.
3. `java Greeting.class` báo lỗi vì JVM hiểu đó là class tên `class` nằm trong package `Greeting` và không tìm thấy.

"Write once, run anywhere" có được vì bytecode giống nhau trên mọi nền tảng, chỉ JVM là bản riêng cho từng OS/CPU.

### Vì sao `main` có chữ ký đó

- `public`: JVM gọi từ bên ngoài class.
- `static`: chưa có object nào lúc khởi động, JVM gọi thẳng qua class.
- `void`: exit code trả bằng `System.exit(code)`, không qua giá trị trả về.
- `String[] args`: tham số dòng lệnh.

Có thể overload `main`; trước Java 25, launcher chỉ gọi đúng chữ ký trên. Từ Java 25 ([JEP 512](https://openjdk.org/jeps/512), preview từ Java 21) launcher chấp nhận `main` không `public`, không `static`, không tham số: ưu tiên bản có `String[]`, còn nếu `main` không `static` thì nó tạo object bằng constructor không tham số rồi mới gọi. File nguồn còn được bỏ hẳn khai báo class (compact source file: `void main() { IO.println("Hi"); }`). Code có thể chạy trước `main` qua static initializer của class chứa `main`.

### Chạy thẳng file nguồn

Từ Java 11 ([JEP 330](https://openjdk.org/jeps/330)), `java Hello.java` biên dịch trong bộ nhớ rồi chạy, tiện cho script, thử nhanh; từ Java 22 ([JEP 458](https://openjdk.org/jeps/458)) chương trình đó dùng được cả các file `.java` khác cùng thư mục. Service production vẫn build bằng Maven/Gradle thành JAR: cần quản lý dependency, test, artifact có version và không tốn thời gian biên dịch mỗi lần khởi động.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp hay gặp: "Bytecode được thực thi thế nào?" → interpreter + JIT (C1/C2), nói được ý tiered compilation là điểm cộng.
- Java phổ biến trong doanh nghiệp nhờ tương thích ngược tốt, hệ sinh thái lớn (Spring, Kafka, Hadoop), công cụ quan sát JVM mạnh và kiểu tĩnh giúp code lớn dễ bảo trì.
- Ý Senior: với container, dùng `jlink` tạo runtime tối giản để image nhỏ hơn.
- **Hiểu lầm thường gặp:** "Java chậm vì thông dịch". Code nóng được JIT biên dịch sang mã máy tối ưu, thường ngang C++ ở steady state.
