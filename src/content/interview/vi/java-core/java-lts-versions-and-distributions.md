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

Java ra bản mới 6 tháng một lần, nhưng chỉ bản LTS (hỗ trợ dài hạn: 17, 21, 25) được vá nhiều năm. Dự án mới chọn Java 25.

```mermaid
flowchart TD
  A["Java 8 LTS"] -->|"4,5 năm"| B["Java 11 LTS"]
  B -->|"3 năm"| C["Java 17 LTS<br/>tối thiểu cho Boot 3, 4"]
  C -->|"2 năm"| D["Java 21 LTS"]
  D -->|"2 năm"| E["Java 25 LTS<br/>chọn cho dự án mới"]
```

**3 ý phải nói:**

1. Production chạy LTS.
2. Spring Boot 3 và 4 cần tối thiểu Java 17.
3. Temurin, Corretto, Oracle đều từ OpenJDK.

## 1. Java 26 hết được vá sau sáu tháng, Java 25 thì không

Java 26 ra tháng 3/2026. Tới tháng 9/2026 Java 27 ra thì Java 26 ngừng nhận bản vá, ai chạy nó trên production phải nâng ngay. Java 25 là LTS nên vẫn được vá nhiều năm.

Bản thường hợp để thử tính năng mới. Thư viện nào chưa chạy được trên 25 thì tạm dùng 21.

## 2. Temurin, Corretto và Oracle JDK khác nhau ở giấy phép

Các bản này build từ gần như cùng mã nguồn OpenJDK nên code chạy như nhau.

Temurin, Corretto và Zulu có bản miễn phí, vá đều. Không có yêu cầu gì đặc biệt thì chọn Temurin. Oracle JDK miễn phí tới một năm sau khi LTS kế tiếp ra, sau đó bản vá mới cho production phải trả phí.

## 3. Tính năng hay dùng trong từng bản LTS

| Bản | Tính năng |
|---|---|
| 8 | lambda, Stream, `Optional`, `java.time` |
| 11 | `var`, `HttpClient` |
| 17 | record, text block, sealed class |
| 21 | virtual thread, pattern matching cho switch |
| 25 | `ScopedValue`, Stream Gatherers, virtual thread hết bị ghim bởi `synchronized` |

Mỗi dòng gồm cả tính năng của các bản thường trước đó, ví dụ `var` có từ Java 10. Cách nâng service cũ: [Nâng service từ Java 8 lên Java 21](https://steelreed.com/interview/java-core/java-8-to-21-upgrade/).

## Câu hỏi nối tiếp

- **Code vẫn chạy, sao phải nâng cấp?** Bản cũ sẽ hết hạn vá bảo mật, framework mới đòi Java mới.
- **Giữ môi trường giống nhau thế nào?** Ghim cùng một bản JDK trong CI và Dockerfile.
- **Bẫy:** Cho rằng OpenJDK kém ổn định nên phải mua Oracle JDK. Từ Java 11 hai bên gần như cùng mã nguồn, tiền trả là cho hỗ trợ.
