---
title: "Bạn dẫn dắt việc nâng một service từ Java 8 lên Java 21 thế nào?"
level: senior
access: pro_only
order: 1020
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
  wrong:
    - "Thư viện cũ còn chưa chắc chạy được trên JDK 21 thì viết lại code chưa có ích; dùng tính năng mới là bước cuối."
    - "Lỗi sẽ lộ ra trước mặt người dùng. Phải thấy nó ở test và canary trước khi đổi production."
    - "Cờ này đã bị bỏ từ Java 17 nên không còn tác dụng trên Java 21; phải nâng thư viện."
---

## Trả lời ngắn

Nâng thư viện trước, chạy test trên JDK mới, thử một máy (canary), ổn rồi mới dùng tính năng mới.

```mermaid
flowchart TD
  A["Kiểm kê: jdeps, dependency, flags"] --> B["Nâng build tool, thư viện"]
  B --> C["Test trên JDK mới"]
  C --> D["Canary: p99, GC, RSS"]
  D --> E["Mới dùng record, virtual thread"]
```

**3 ý phải nói:**

1. Rủi ro lớn nhất ở thư viện, không ở code.
2. Spring Boot 3 cần Java 17, đổi `javax` sang `jakarta`.
3. Đo latency, GC, RAM trước và sau.

## 1. Flag và API cũ bị xoá

Container vừa bật đã tắt, log báo `Unrecognized VM option 'UseConcMarkSweepGC'`. Code không sai, lỗi ở flag cũ trong script khởi động. Từ 8 lên 21 có vài mốc dễ lỗi:

| Mốc | Thay đổi | Hậu quả hay gặp |
|---|---|---|
| 9 | che API nội bộ JDK | cảnh báo truy cập trái phép |
| 11 | xoá JAXB, JAX-WS | thiếu class, phải thêm dependency |
| 14 | xoá bộ GC CMS | JDK 14 bỏ qua flag cũ, từ 15 không khởi động |
| 16, 17 | khoá API nội bộ, bỏ `--illegal-access` | `InaccessibleObjectException` |

## 2. Nâng thư viện trước JDK

Lombok, Mockito và agent giám sát đụng sâu vào bytecode hoặc API nội bộ, nên bản cũ hay lỗi trên JDK 21. Phải lên bản mới, không còn cờ nào mở khoá hàng loạt.

Spring Boot thì đi hai bước: lên 2.7 trước, rồi mới sang 3 và đổi `javax.*` thành `jakarta.*`. Lúc hỏng còn biết tại bước nào.

## 3. Các bước nâng cấp

1. Kiểm kê: `jdeps --jdk-internals`, danh sách thư viện, JVM flags.
2. Nâng công cụ build và thư viện, chạy test trên JDK mới.
3. Canary một máy, so p99, GC pause, RAM với máy cũ.
4. Đổi hết các máy, rồi mới dùng record, virtual thread.

Cuối 2026, dự án mới thường nhắm Java 25 và Spring Boot 4.

## Câu hỏi nối tiếp

- **Nhảy thẳng 8 lên 21 được không?** Được, nhưng vẫn phải đọc hướng dẫn nâng cấp của 9, 11, 17.
- **Rollback thế nào?** Giữ sẵn image cũ; tính năng rủi ro bật bằng cờ (feature flag).
- **Bẫy:** Tính công theo việc đổi số `sourceCompatibility` thì dễ trễ hạn. Phần lớn công sức nằm ở thư viện và flag.
