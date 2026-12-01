---
title: "Bạn dẫn dắt việc nâng một service từ Java 8 lên Java 21 thế nào?"
level: senior
access: pro
order: 1010
subtopic: performance-upgrades
tags: [java-21, migration, jpms]
posts: [java-17-21-record-sealed-pattern-matching, reflection-annotation-va-annotation-processor]
related: [java-record-vs-class, java-annotations-retention-and-processing, java-reflection-uses-and-costs]
quiz:
  question: "Nâng một service Spring Boot 2 dùng Lombok, Mockito cũ từ Java 8 lên 21. Bước đầu nên làm gì?"
  options:
    - "Viết lại code sang record và virtual thread để tận dụng Java 21"
    - "Nâng build tool và dependency trước, rồi chạy test trên JDK mới"
    - "Đổi JDK trên production trước, lỗi ở đâu thì sửa ở đó"
    - "Thêm `--illegal-access=permit` để thư viện cũ chạy tiếp"
  answer: 1
  why: "Rủi ro lớn nhất là dependency (Spring Boot 3, Lombok, Mockito/ByteBuddy), nên nâng chúng trước rồi mới canary. `--illegal-access` đã bị bỏ từ Java 17, không cứu được."
---

## Trả lời ngắn

Coi đây là **đổi nền tảng**, không phải đổi số version: đọc breaking change từng mốc LTS, **nâng build tool và thư viện trước**, chạy test trên JDK mới, canary rồi mới dùng tính năng mới. Rủi ro lớn nhất nằm ở **dependency**.

```mermaid
flowchart TD
  A["Kiểm kê: jdeps, dependency, flags"] --> B["Nâng build tool, thư viện"]
  B --> C["Test trên JDK mới"]
  C --> D["Canary: p99, GC, RSS"]
  D --> E["Mới dùng record, virtual thread"]
```

**3 ý phải nói:**

1. Đọc breaking change ở **9, 11, 17, 21**: API nội bộ bị che, Java EE và CMS bị xoá, **strong encapsulation** mặc định từ 16/17.
2. Dependency hay vỡ nhất: **Spring Boot 3** (Java 17, javax → jakarta), **Lombok**, **Mockito/ByteBuddy**, agent APM; nâng chúng **trước** khi sửa code.
3. **Canary** kèm số đo trước/sau (p99, GC pause, RSS, startup); tính năng mới chỉ bật khi bản nâng đã ổn định.

## 1. Mỗi mốc phá vỡ gì?

| Mốc | Thay đổi chính | Hậu quả hay gặp |
|---|---|---|
| Java 9 | Module system, che API nội bộ (`sun.misc.*`); GC mặc định Parallel → G1 | Cảnh báo illegal access, hành vi GC khác |
| Java 11 | Xoá Java EE modules (JAXB, JAX-WS) và CORBA | Thiếu class, phải thêm dependency |
| Java 14 | Xoá CMS (`-XX:+UseConcMarkSweepGC`) | JVM không khởi động với flag cũ |
| Java 16/17 | Strong encapsulation mặc định, bỏ `--illegal-access` | `InaccessibleObjectException` khi `setAccessible(true)` |

## 2. Dependency nào hay vỡ?

- **Spring Boot 3**: cần Java 17, Jakarta EE 9+ (`jakarta.persistence`), Hibernate 6.
- **Lombok**: dùng API nội bộ `javac`, phải nâng lên bản hỗ trợ JDK đích.
- **Mockito/ByteBuddy, agent APM**: sinh bytecode, cần bản biết JDK mới.
- **Thư viện reflection vào JDK**: cách tạm `--add-opens java.base/java.lang=ALL-UNNAMED`, cách đúng là nâng thư viện.

## 3. Kế hoạch từng bước?

1. **Kiểm kê**: `jdeps --jdk-internals`, danh sách dependency, plugin Maven/Gradle, base Docker image, JVM flags.
2. **Nâng công cụ**: Gradle/Maven, Lombok, Mockito, Jackson; chạy test trên JDK mới.
3. **Canary** một instance: so latency p99, GC pause, RSS, startup time; theo dõi bằng JFR.
4. **Rồi mới** dùng record, sealed, virtual thread, pattern matching, text block.

## 4. Hôm nay nên nhắm bản nào?

Cuối 2026, dự án nâng cấp thường nhắm **Java 25 (LTS) + Spring Boot 4**. Boot 4 vẫn cần Java 17+, nhưng chuyển sang Jackson 3 và Jakarta EE 11. Spring Boot 3.5 đã hết hỗ trợ miễn phí từ 6/2026.

## Câu hỏi nối tiếp

- **Đi thẳng 8 → 21 được không?** Được, nhưng vẫn phải đọc migration guide của 9, 11, 17.
- **Rollback thế nào?** Giữ image cũ sẵn sàng; tính năng rủi ro như virtual thread bật bằng feature flag.
- **Container có khác gì?** Nhận biết giới hạn CPU/RAM của container tốt hơn từ 8u191/10; kiểm tra lại heap sizing.
- **Bẫy:** "Chỉ cần đổi `sourceCompatibility`." Phần lớn công sức là dependency và flags runtime.
