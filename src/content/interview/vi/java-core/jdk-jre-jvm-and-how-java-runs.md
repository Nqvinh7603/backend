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
  wrong:
    - "`javac` chỉ dùng để biên dịch source lúc build; JAR đã là bytecode nên chạy không cần nó."
    - "JAR chỉ chứa class của app và dependency; `java.lang`, `java.util` nằm trong runtime."
    - "JAR chứa bytecode, không phải mã máy; phải có JVM đọc và chạy nó."
---

## Trả lời ngắn

JVM chạy bytecode. JRE là JVM cộng thư viện chuẩn. JDK là JRE cộng công cụ phát triển như `javac`.

```mermaid
flowchart TD
  J["Greeting.java"] -->|"javac, có trong JDK"| C["Greeting.class: bytecode"]
  C -->|"java Greeting"| L["JVM: ClassLoader nạp<br/>verifier kiểm tra"]
  L --> I["Interpreter chạy main"]
  I -->|"code nóng"| T["JIT dịch ra mã máy"]
```

**3 ý phải nói:**

1. JDK để viết, JRE để chạy, JVM thực thi.
2. `javac` tạo bytecode, chạy mọi nơi có JVM.
3. Server chạy JAR chỉ cần runtime (image `-jre`).

## 1. Từ `Greeting.java` tới dòng đầu của `main`

Gõ `javac Greeting.java`, thư mục có thêm `Greeting.class`. File này chứa bytecode, CPU không đọc trực tiếp được.

Gõ tiếp `java Greeting` thì JVM khởi động, nạp class, kiểm tra bytecode hợp lệ rồi gọi `main`. Ban đầu nó thông dịch từng lệnh. Method nào được gọi nhiều thì JIT dịch sang mã máy.

```java
// javac Greeting.java  -> tạo Greeting.class (bytecode)
// java Greeting        -> JVM nạp class, chạy main
// Code chạy nhiều lần -> JIT dịch sang mã máy cho nhanh
```

Bytecode build trên máy Windows vẫn chạy trên server Linux, miễn là JVM ở đó không cũ hơn bản Java bạn build.

## 2. Server cài JRE, máy dev cài JDK

JVM lo phần chạy: thông dịch, JIT và dọn rác (GC). Nhưng chương trình nào cũng cần `String`, `List`, nên phải kèm thư viện chuẩn, thành JRE. Máy dev cần thêm `javac` để biên dịch, `jar` để đóng gói, `jlink` để cắt gọn runtime, và đó là JDK.

JAR đã build sẵn thì `eclipse-temurin:25-jre` là đủ, image nhỏ hơn bản JDK. Muốn gọn nữa thì dùng `jlink` đóng gói đúng những module app cần.

Đổi lại, bản JRE không có `jcmd` và `jstack`. Lúc app treo mà cần thread dump thì bạn sẽ nhớ tới chúng, nên quyết định chuyện này trước khi deploy.

## Câu hỏi nối tiếp

- **JAR có phải mã máy không?** Không, bên trong là bytecode, vẫn cần JVM để chạy.
- **Vì sao `main` là `static`?** Lúc khởi động chưa có object nào để gọi method. Từ Java 25, `main` được phép là instance method: launcher tự tạo object.
- **Bẫy:** Chê Java chậm vì thông dịch là bỏ quên JIT. Code chạy nhiều đã thành mã máy; phần chậm thường thấy là lúc mới khởi động.
