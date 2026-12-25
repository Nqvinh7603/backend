---
title: "AOT cache ở Java 24–25 giúp Spring Boot khởi động nhanh hơn thế nào, và khác GraalVM native image ra sao?"
level: senior
access: pro_only
order: 190
subtopic: jvm-internals
tier: extended
tags: [jvm, aot-cache, startup, project-leyden, java-25, graalvm]
posts: [nang-java-21-len-25, docker-cho-spring-boot]
related: [jit-compilation-and-jvm-warmup, compact-object-headers, jvm-class-loading-parent-delegation]
quiz:
  question: "Image huấn luyện AOT cache bằng `-cp target/classes:lib/*` nhưng chạy bằng `java -XX:AOTCache=app.aot -jar app.jar`. Chuyện gì xảy ra?"
  options:
    - "JVM tự sửa cache cho khớp classpath mới ở lần chạy đầu"
    - "JVM dừng ngay với lỗi không nạp được cache"
    - "App chạy nhưng class bị nạp hai lần, tốn gấp đôi metaspace"
    - "JVM ghi lỗi ở log `aot` rồi chạy tiếp không có cache"
  answer: 3
  why: "Cache chỉ hợp lệ với cùng JDK build và cùng classpath (chỉ jar). Lệch thì mặc định (`AOTMode=auto`) JVM bỏ cache và chạy bình thường, nên dễ không ai thấy. Muốn lỗi to thì dùng `-XX:AOTMode=on`."
  wrong:
    - "Lúc chạy production JVM chỉ đọc cache, không sửa hay ghi lại; phải huấn luyện lại với đúng classpath."
    - "Dừng ngay là hành vi của `-XX:AOTMode=on`; mặc định là `auto`, lệch thì JVM vẫn chạy tiếp."
    - "Cache không khớp thì bị bỏ hẳn, nên class chỉ được nạp một lần theo cách thường."
---

## Trả lời ngắn

**AOT cache** lưu class đã nạp, đã link và profile từ **một lần chạy huấn luyện**. Lần sau JVM **khởi động nhanh hơn**, JIT vẫn chạy (JEP 483, 514, 515).

```mermaid
flowchart TD
  B["Build image"] --> T["Chạy huấn luyện<br/>-XX:AOTCacheOutput=app.aot"]
  T --> R["Chạy thật<br/>-XX:AOTCache=app.aot"]
  R --> Q{"Cùng JDK, cùng classpath?"}
  Q -->|"có"| F["Khởi động nhanh hơn"]
  Q -->|"không"| S["Bỏ cache, chạy chậm như cũ"]
```

**3 ý phải nói:**

1. Huấn luyện trong image chạy thật.
2. Lệch JDK hay classpath: cache bị bỏ qua lặng lẽ.
3. Native image nhanh hơn nhưng mất JIT.

## 1. Chọn AOT cache hay native image?

| | AOT cache | GraalVM native image |
| --- | --- | --- |
| Khởi động | nhanh hơn, JEP 483 ghi PetClinic ~40% | nhanh nhất, cỡ trăm ms |
| Đổi code | không | reflection, proxy phải khai báo |
| Throughput lâu dài | JIT như thường | thường thấp hơn nếu không có PGO |

## 2. Lỗi hay gặp?

- Huấn luyện ở stage build, chạy ở stage khác: JDK build lệch.
- Classpath có thư mục (`target/classes`): cache chỉ nhận jar.
- Không kiểm: thêm smoke test `-XX:AOTMode=on`, không nạp được là JVM dừng.

## Câu hỏi nối tiếp

- **Spring Boot huấn luyện thế nào?** Chạy với `-Dspring.context.exit=onRefresh`: dựng context xong thì thoát.
- **Khác CDS cũ?** AOT cache xây trên CDS, thêm class đã link sẵn và profile cho JIT.
- **Bẫy:** "AOT cache biên dịch app ra mã máy như native image." Nó chỉ lưu class đã nạp và profile; JIT vẫn chạy.
