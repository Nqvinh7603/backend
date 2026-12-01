---
title: "LTS là gì, dự án mới chọn bản Java nào? OpenJDK, Oracle JDK, Temurin, Corretto khác nhau ra sao?"
level: mid
access: pro
order: 130
subtopic: how-java-runs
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
---

## Trả lời ngắn

Java ra bản mới **mỗi 6 tháng**; **một số bản là LTS** (8, 11, 17, 21, 25) được vá bảo mật nhiều năm. Dự án mới chọn **LTS mới nhất mà framework hỗ trợ ổn định**, hiện là **Java 25** (hoặc 21).

```mermaid
flowchart TD
  A["Java 8 LTS"] -->|"4,5 năm"| B["Java 11 LTS"]
  B -->|"3 năm"| C["Java 17 LTS<br/>tối thiểu cho Boot 3, 4"]
  C -->|"2 năm"| D["Java 21 LTS"]
  D -->|"2 năm"| E["Java 25 LTS<br/>chọn cho dự án mới"]
```

**3 ý phải nói:**

1. **6 tháng một bản**, bản thường chỉ được vá tới bản kế tiếp; từ 17 trở đi **2 năm một LTS**; production chạy LTS.
2. Dự án mới: **Java 25** (hoặc 21 nếu thư viện chưa theo kịp); Spring Boot 3 và 4 cần **tối thiểu Java 17**.
3. **Temurin, Corretto, Zulu, Oracle JDK** đều build từ **OpenJDK**, hiệu năng gần như nhau; khác ở **giấy phép, lịch vá, hỗ trợ thương mại**.

## 1. LTS khác bản thường thế nào?

| Loại | Ví dụ | Được vá tới |
|---|---|---|
| LTS | 17, 21, 25 | nhiều năm (tuỳ nhà phân phối) |
| Bản thường | 22, 23, 24, 26 | chỉ tới khi bản kế tiếp ra (6 tháng) |

Production nên chạy LTS. Spring Boot 3 và 4 đều cần tối thiểu Java 17; dòng 3.x hết hỗ trợ OSS từ 6/2026.

## 2. Chọn bản phân phối nào?

- **OpenJDK**: mã nguồn chung.
- **Temurin** (Eclipse Adoptium), **Corretto** (Amazon), **Zulu** (Azul): miễn phí, vá đều; doanh nghiệp hay chọn.
- **Oracle JDK**: từ 17 có giấy phép NFTC miễn phí trong thời gian giới hạn, sau đó bản vá cần trả phí.

Hiệu năng giữa các bản build từ cùng phiên bản OpenJDK **gần như giống nhau**.

## 3. Từ 8 tới 21 có gì dùng hằng ngày?

| Bản | Tính năng |
|---|---|
| 8 | lambda, Stream, `Optional`, `java.time` |
| 10–11 | `var`, `HttpClient`, `String.isBlank/strip/lines` |
| 14–17 | switch expression, text block `"""`, record, pattern matching `instanceof`, sealed class |
| 21 | virtual thread, pattern matching cho switch, record pattern, sequenced collections |

`var` chỉ là **suy luận kiểu lúc biên dịch**: `var list = new ArrayList<String>()` vẫn có kiểu tĩnh. Tránh khi làm mất thông tin (`var x = service.process()`).

Nâng một service cũ lên LTS mới cần lưu ý gì thì xem câu [Nâng service từ Java 8 lên Java 21](/interview/java-core/java-8-to-21-upgrade/).

## Câu hỏi nối tiếp

- **Vì sao phải nâng cấp nếu code vẫn chạy?** Hết hạn vá bảo mật, GC tốt hơn, image container nhỏ hơn; tính năng mới chỉ là phần thưởng.
- **Giữ môi trường nhất quán thế nào?** Ghim bản JDK trong CI và Dockerfile, ví dụ `eclipse-temurin:25-jre`.
- **Bẫy:** "OpenJDK kém ổn định hơn Oracle JDK." Từ Java 11 hai bên gần như cùng mã nguồn.
