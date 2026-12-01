---
title: "JDK, JRE và JVM khác nhau thế nào? Một chương trình Java chạy từ source tới main ra sao?"
level: junior
access: free
order: 110
subtopic: how-java-runs
tags: [jvm, jdk, basics]
posts: [java-co-ban, hello-world-va-ba-loai-loi-java]
related: [java-checked-vs-unchecked-exceptions, jit-compilation-and-jvm-warmup, java-lts-versions-and-distributions]
quiz:
  question: "Server production chỉ cần chạy một file JAR đã build sẵn. Tối thiểu cần cài gì?"
  options:
    - "Một runtime: JVM cùng thư viện chuẩn, như image `-jre`"
    - "JDK đầy đủ, vì phải có `javac` để chạy JAR"
    - "Chỉ JVM trần, vì thư viện chuẩn đã nằm trong JAR"
    - "Không cần gì, vì JAR đã được biên dịch ra mã máy"
  answer: 0
  why: "Chạy bytecode cần JVM cộng thư viện chuẩn, tức một JRE; `javac` chỉ cần lúc build. JAR chứa bytecode, không phải mã máy, nên vẫn cần JVM."
---

## Trả lời ngắn

**JVM** là máy ảo chạy bytecode; **JRE** = JVM + thư viện chuẩn; **JDK** = JRE + công cụ phát triển. Dễ nhớ: **JDK để viết code, JRE để chạy, JVM là thứ thực thi**.

```mermaid
flowchart TD
  J["Greeting.java"] -->|"javac, có trong JDK"| C["Greeting.class: bytecode"]
  C -->|"java Greeting"| L["JVM: ClassLoader nạp<br/>verifier kiểm tra"]
  L --> I["Interpreter chạy main"]
  I -->|"code nóng"| T["JIT dịch ra mã máy"]
```

**3 ý phải nói:**

1. **JVM** chạy bytecode; **JRE** = JVM + thư viện chuẩn; **JDK** = JRE + công cụ (`javac`, `jar`, `jdeps`, `jlink`).
2. `javac` tạo **bytecode `.class`** không phụ thuộc OS; `java` khởi động JVM, **ClassLoader nạp**, interpreter chạy, **JIT** dịch code nóng.
3. Server chỉ chạy JAR cần một runtime (image **`-jre`** hoặc tự đóng gói bằng **`jlink`**); từ **Java 25** `main` gọn hơn, có compact source file.

## 1. Ba thứ lồng nhau thế nào?

| Thành phần | Gồm | Dùng để |
|---|---|---|
| JVM | máy ảo: class loader, interpreter, JIT, GC | chạy bytecode |
| JRE | JVM + thư viện chuẩn | chạy chương trình |
| JDK | JRE + `javac`, `jar`, `jdeps`, `jlink`... | phát triển |

- **Máy dev, CI build**: cài JDK.
- **Server, container chỉ chạy JAR**: một runtime là đủ. Từ Java 11 Oracle không phát hành JRE riêng nữa; dùng image `-jre` của Eclipse Temurin (vẫn có cho 17, 21, 25) hoặc tự đóng gói runtime gọn bằng `jlink`.
- Cần `jcmd`, `jstack` để chẩn đoán trên server thì vẫn phải có JDK (hoặc đính một container debug).

## 2. Từ source tới `main` ra sao?

1. **`javac Greeting.java`** tạo `Greeting.class` chứa bytecode, không phụ thuộc hệ điều hành.
2. **`java Greeting`** (tên class, không đuôi `.class`) khởi động JVM.
3. **ClassLoader nạp class**, bytecode verifier kiểm tra.
4. **Interpreter chạy**, JIT biên dịch đoạn code nóng sang mã máy.

`java Greeting.class` báo lỗi: JVM hiểu đó là class `class` trong package `Greeting`.

"Write once, run anywhere": bytecode giống nhau mọi nơi, chỉ JVM là bản riêng cho từng OS/CPU.

## 3. Vì sao `main` có chữ ký đó?

- **`public`**: JVM gọi từ bên ngoài class.
- **`static`**: lúc khởi động chưa có object nào.
- **`void`**: exit code trả bằng `System.exit(code)`.
- **`String[] args`**: tham số dòng lệnh.

Từ **Java 25** ([JEP 512](https://openjdk.org/jeps/512), preview từ Java 21), launcher chấp nhận `main` không `public`, không `static`, không tham số; file nguồn còn bỏ được khai báo class:

```java
void main() { IO.println("Hi"); }   // compact source file, Java 25
```

## 4. Chạy thẳng file `.java` được không?

- **Java 11** ([JEP 330](https://openjdk.org/jeps/330)): `java Hello.java` biên dịch trong bộ nhớ rồi chạy.
- **Java 22** ([JEP 458](https://openjdk.org/jeps/458)): dùng được cả các file `.java` khác cùng thư mục.

Tiện cho script, thử nhanh. Production vẫn build bằng Maven/Gradle thành JAR: quản lý dependency, test, artifact có version, không biên dịch lại mỗi lần khởi động.

## Câu hỏi nối tiếp

- **Bytecode được thực thi thế nào?** Interpreter + JIT (C1/C2); nói được ý tiered compilation là điểm cộng.
- **Vì sao doanh nghiệp chuộng Java?** Tương thích ngược tốt, hệ sinh thái lớn (Spring, Kafka, Hadoop), công cụ quan sát JVM mạnh, kiểu tĩnh dễ bảo trì code lớn.
- **Image container gọn thế nào?** `jlink` tạo runtime tối giản.
- **Bẫy:** "Java chậm vì thông dịch." Code nóng được JIT biên dịch sang mã máy tối ưu, thường ngang C++ ở steady state.

::::deep[Chi tiết launcher Java 25]
- Trước Java 25, có thể overload `main` nhưng launcher chỉ gọi đúng `public static void main(String[])`.
- Java 25: launcher ưu tiên bản có `String[]`; nếu `main` không `static` thì tạo object bằng constructor không tham số rồi mới gọi.
- Code có thể chạy trước `main` qua static initializer của class chứa `main`.
::::
