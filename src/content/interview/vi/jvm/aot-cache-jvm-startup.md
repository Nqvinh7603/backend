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
  why: "Cache chỉ hợp lệ với cùng JDK build và cùng classpath (chỉ jar). Lệch thì mặc định (`AOTMode=auto`) JVM bỏ cache và chạy bình thường, nên khó nhận ra. Muốn JVM dừng khi lệch thì dùng `-XX:AOTMode=on`."
  wrong:
    - "Lúc chạy production JVM chỉ đọc cache, không sửa hay ghi lại; phải huấn luyện lại với đúng classpath."
    - "Dừng ngay là hành vi của `-XX:AOTMode=on`; mặc định là `auto`, lệch thì JVM vẫn chạy tiếp."
    - "Cache không khớp thì bị bỏ hẳn, nên class chỉ được nạp một lần theo cách thường."
---

## Trả lời ngắn

AOT cache lưu class đã nạp, đã link và profile từ một lần chạy huấn luyện. Lần sau JVM khởi động nhanh hơn, JIT vẫn chạy (JEP 483, 514, 515).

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

## 1. AOT cache bỏ bớt việc nạp class lúc khởi động

Mỗi lần pod khởi động, JVM lại mở jar, đọc và link lại hàng nghìn class của Spring. Java 25 cho làm trước việc này khi build image:

```dockerfile
COPY target/app.jar /tmp/app.jar
RUN java -Djarmode=tools -jar /tmp/app.jar extract --destination /app
WORKDIR /app
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "app.jar"]
```

`RUN` đầu tách jar của Spring Boot, để nguyên thì cache không có tác dụng. `RUN` sau khởi động app, dựng xong context thì thoát và ghi cache. JEP 483 đo Spring PetClinic khởi động nhanh hơn khoảng 40%.

## 2. Sai classpath thì JVM bỏ cache mà app vẫn chạy

Cache chỉ dùng được với đúng JDK build và đúng classpath lúc huấn luyện. Huấn luyện ở stage build rồi chạy ở stage có JDK khác là hỏng. Classpath có thư mục như `target/classes` cũng vậy, vì cache chỉ nhận jar.

Mặc định là `AOTMode=auto`: JVM ghi lỗi ở log `aot` rồi khởi động chậm như cũ. Nên thêm smoke test với `-XX:AOTMode=on`, không nạp được cache thì JVM dừng.

## 3. Khi nào chọn AOT cache, khi nào chọn native image

GraalVM native image biên dịch sẵn cả app ra mã máy nên khởi động nhanh nhất. Đổi lại, reflection và proxy phải khai báo, và throughput lâu dài thường thấp hơn nếu không có PGO. Service chạy nhiều ngày hợp AOT cache hơn: không sửa code, vẫn có JIT.

## Câu hỏi nối tiếp

- **Khác CDS cũ?** AOT cache xây trên CDS, thêm class đã link sẵn và profile cho JIT.
- **Profile giúp gì?** JIT biết sớm method nào chạy nhiều nên biên dịch sớm hơn.
- **Bẫy:** AOT cache ở Java 25 không chứa mã máy của app. Bỏ bước làm nóng thì những request đầu vẫn chậm.
