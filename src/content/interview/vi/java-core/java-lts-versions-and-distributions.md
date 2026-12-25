---
title: "LTS là gì, dự án mới chọn bản Java nào? OpenJDK, Oracle JDK, Temurin, Corretto khác nhau ra sao?"
level: mid
access: pro
order: 130
subtopic: how-java-runs
tier: extended
tags: [java-versions, jdk, upgrade]
posts: [java-co-ban, bien-va-kieu-du-lieu-java]
related: [jdk-jre-jvm-and-how-java-runs, jit-compilation-and-jvm-warmup, sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
quiz:
  question: "Hôm nay bắt đầu một dự án Spring Boot mới. Nên chọn bản Java nào?"
  options:
    - "Bản non-LTS mới nhất, vì có nhiều tính năng nhất"
    - "Java 11, vì phổ biến và ổn định nhất"
    - "Java 25, LTS mới nhất (hoặc 21 nếu thư viện chưa theo kịp)"
    - "Java 8, vì thư viện nào cũng hỗ trợ"
  answer: 2
  why: "Production nên chạy LTS mới nhất mà framework hỗ trợ ổn định. Bản non-LTS chỉ được vá tới bản kế tiếp, còn Spring Boot 3 và 4 cần tối thiểu Java 17."
  wrong:
    - "Bản non-LTS chỉ được vá khoảng 6 tháng, tới khi có bản kế tiếp, nên production phải nâng liên tục."
    - "Java 11 đã quá cũ: Spring Boot 3 và 4 cần tối thiểu Java 17 nên không chạy trên nó."
    - "Thư viện mới đã bỏ Java 8: Spring Boot 3 trở lên cần tối thiểu Java 17."
---

## Trả lời ngắn

Java ra bản mới **6 tháng một lần**; chỉ bản **LTS** (hỗ trợ dài hạn: 17, 21, 25) được vá nhiều năm. Dự án mới chọn **Java 25**.

```mermaid
flowchart TD
  A["Java 8 LTS"] -->|"4,5 năm"| B["Java 11 LTS"]
  B -->|"3 năm"| C["Java 17 LTS<br/>tối thiểu cho Boot 3, 4"]
  C -->|"2 năm"| D["Java 21 LTS"]
  D -->|"2 năm"| E["Java 25 LTS<br/>chọn cho dự án mới"]
```

**3 ý phải nói:**

1. Production chạy **LTS**.
2. Spring Boot 3 và 4 cần **tối thiểu Java 17**.
3. Temurin, Corretto, Oracle đều từ **OpenJDK**.

## 1. LTS khác bản thường thế nào?

LTS giống điện thoại còn được cập nhật bảo mật lâu năm.

| Loại | Ví dụ | Được vá tới |
|---|---|---|
| LTS | 17, 21, 25 | nhiều năm |
| Bản thường | 24, 26, 27 | chỉ tới khi bản sau ra |

## 2. Chọn bản phân phối nào?

Các bản build từ cùng mã nguồn OpenJDK nên chạy nhanh như nhau, khác ở giấy phép.

- **Temurin, Corretto, Zulu**: miễn phí, vá đều, doanh nghiệp hay dùng.
- **Oracle JDK**: miễn phí một thời gian, sau đó bản vá phải trả phí.

## 3. Các bản LTS gần đây thêm gì hay dùng?

| Bản | Tính năng |
|---|---|
| 8 | lambda, Stream, `Optional`, `java.time` |
| 11 | `var`, `HttpClient` |
| 17 | record, text block, sealed class |
| 21 | virtual thread, pattern matching cho switch |
| 25 | `ScopedValue`, Stream Gatherers, virtual thread hết bị ghim bởi `synchronized` |

Nâng service cũ lên bản mới xem câu [Nâng service từ Java 8 lên Java 21](https://steelreed.com/interview/java-core/java-8-to-21-upgrade/).

## Câu hỏi nối tiếp

- **Code vẫn chạy, sao phải nâng cấp?** Hết hạn vá bảo mật; bản mới còn có GC tốt hơn.
- **Giữ môi trường giống nhau thế nào?** Ghim bản JDK trong CI và Dockerfile.
- **Bẫy:** "OpenJDK kém ổn định hơn Oracle JDK." Từ Java 11 hai bên gần như cùng mã nguồn.
