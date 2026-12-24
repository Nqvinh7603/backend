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

**JVM** chạy bytecode. **JRE** = JVM + thư viện chuẩn. **JDK** = JRE + công cụ build như `javac`.

```mermaid
flowchart TD
  J["Greeting.java"] -->|"javac, có trong JDK"| C["Greeting.class: bytecode"]
  C -->|"java Greeting"| L["JVM: ClassLoader nạp<br/>verifier kiểm tra"]
  L --> I["Interpreter chạy main"]
  I -->|"code nóng"| T["JIT dịch ra mã máy"]
```

**3 ý phải nói:**

1. JDK để **viết**, JRE để **chạy**, JVM **thực thi**.
2. `javac` tạo **bytecode**, chạy mọi nơi có JVM.
3. Server chạy JAR chỉ cần **runtime** (image `-jre`).

## 1. Ba thứ lồng nhau thế nào?

Giống búp bê lồng nhau: JDK chứa JRE, JRE chứa JVM.

| Thành phần | Gồm | Dùng để |
|---|---|---|
| JVM | máy ảo, JIT, GC (dọn rác) | chạy bytecode |
| JRE | JVM + thư viện chuẩn | chạy chương trình |
| JDK | JRE + `javac`, `jar`, `jlink` | phát triển |

## 2. Từ code tới lúc chạy diễn ra sao?

`javac` dịch code ra bytecode, `java` khởi động JVM để chạy nó.

```java
// javac Greeting.java  -> tạo Greeting.class (bytecode)
// java Greeting        -> JVM nạp class, chạy main
// Code chạy nhiều lần -> JIT dịch sang mã máy cho nhanh
```

## 3. Server cần cài gì?

Chỉ chạy JAR thì một runtime là đủ.

- Dùng image `eclipse-temurin:25-jre`, hoặc tự đóng gói runtime gọn bằng `jlink`.
- Cần công cụ chẩn đoán như `jcmd`, `jstack` thì phải có JDK.

## Câu hỏi nối tiếp

- **JAR có phải mã máy không?** Không, đó là bytecode, vẫn cần JVM để chạy.
- **Vì sao `main` là `static`?** Lúc khởi động chưa có object nào để gọi method. Từ Java 25, `main` được phép là instance method: launcher tự tạo object.
- **Bẫy:** "Java chậm vì thông dịch." Code chạy nhiều được JIT dịch sang mã máy, tốc độ gần C++.
