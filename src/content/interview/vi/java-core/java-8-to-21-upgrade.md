---
title: "Bạn dẫn dắt việc nâng một service từ Java 8 lên Java 21 thế nào?"
level: senior
access: pro
order: 1170
tags: [java-21, migration, jpms]
posts: [java-17-21-record-sealed-pattern-matching, reflection-annotation-va-annotation-processor]
related: [java-record-vs-class, java-annotations-retention-and-processing, java-reflection-uses-and-costs]
---

## Trả lời ngắn

Coi đây là thay đổi nền tảng chứ không phải đổi số version: lên theo từng bước LTS (8 → 11 → 17 → 21) hoặc ít nhất kiểm tra breaking change ở từng mốc, nâng build tool và thư viện trước, chạy trên JDK mới với `--release` cũ, sửa lỗi biên dịch và runtime, rồi mới dùng tính năng mới. Rủi ro lớn nhất không nằm ở code của mình mà ở dependency: Spring Boot 2 → 3 (javax → jakarta), Lombok, Mockito/ByteBuddy, thư viện dùng reflection vào nội bộ JDK.

## Giải thích sâu

### Các breaking change chính
- Java 9: module system, nhiều API nội bộ (`sun.misc.*`) bị che; Java 11 xoá Java EE modules (JAXB, JAX-WS) và CORBA, cần thêm dependency.
- Java 16/17: strong encapsulation mặc định, `--illegal-access` bị bỏ. Reflection `setAccessible(true)` vào package không được `opens` (ví dụ field `value` của `String`) ném `InaccessibleObjectException`; cách tạm là `--add-opens java.base/java.lang=ALL-UNNAMED`, cách đúng là nâng thư viện.
- Lombok/annotation processor dùng API nội bộ `javac`, nên phải nâng Lombok lên bản hỗ trợ JDK đích.
- Spring Boot 3 yêu cầu Java 17 và Jakarta EE 9+ (`jakarta.persistence`), Hibernate 6. Spring Boot 3.5 hết hỗ trợ miễn phí từ 6/2026; Spring Boot 4 vẫn cần Java 17+ nhưng đổi sang Jackson 3 và Jakarta EE 11, nên dự án nâng cấp hôm nay thường nhắm Java 25 (LTS) + Boot 4.
- GC mặc định đổi từ Parallel sang G1 (Java 9); container awareness tốt hơn từ 8u191/10.

### Kế hoạch
1. Kiểm kê: `jdeps --jdk-internals`, danh sách dependency, plugin Maven/Gradle.
2. Nâng Gradle/Maven, Lombok, Mockito, Jackson; chạy test trên JDK 21.
3. Canary một instance, so sánh latency p99, GC pause, RSS, startup time; theo dõi bằng JFR.
4. Sau khi ổn định mới dùng record, sealed, virtual thread, pattern matching, `String` text block.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: nêu số đo trước/sau (ví dụ GC pause, memory) và kế hoạch rollback (giữ image cũ, feature flag cho virtual thread).
- Nối tiếp: "Vì sao không đi thẳng 8 → 21?" → được, nhưng phải đọc migration guide của 9, 11, 17 vì lỗi tích luỹ.
- Kiểm tra cả base Docker image, agent APM, JVM flags đã bị xoá (`-XX:+UseConcMarkSweepGC` bị xoá ở Java 14, JVM không khởi động).
- **Hiểu lầm thường gặp:** chỉ cần đổi `sourceCompatibility`. Phần lớn công sức là dependency và flags runtime.
