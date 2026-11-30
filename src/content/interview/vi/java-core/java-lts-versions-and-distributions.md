---
title: "LTS là gì, dự án mới chọn bản Java nào? OpenJDK, Oracle JDK, Temurin, Corretto khác nhau ra sao?"
level: mid
access: pro
order: 130
subtopic: how-java-runs
tags: [java-versions, jdk, upgrade]
posts: [java-co-ban, bien-va-kieu-du-lieu-java]
related: [jdk-jre-jvm-and-how-java-runs, jit-compilation-and-jvm-warmup, sealed-interface-pattern-matching-switch]
---

## Trả lời ngắn

Java ra bản mới **mỗi 6 tháng**; **một số bản là LTS** (Long-Term Support, hỗ trợ dài hạn: 8, 11, 17, 21, 25; 8 → 11 → 17 cách nhau 3 năm, từ 17 trở đi cứ 2 năm một bản) được vá bảo mật nhiều năm. Dự án mới chọn **LTS mới nhất mà framework hỗ trợ ổn định**, hiện là **Java 25** (hoặc 21 nếu thư viện chưa theo kịp). Temurin, Corretto, Zulu, Oracle JDK đều **build từ OpenJDK**, khác chủ yếu ở giấy phép, lịch vá và hỗ trợ thương mại.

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

## 4. Nâng 8/11 lên LTS mới cần lưu ý gì?

- **Module system** (Java 9+): API nội bộ như `sun.misc` bị khoá; reflection sâu cần `--add-opens`.
- **Java EE bị gỡ** (JAXB, JAX-WS): thêm dependency; Spring Boot 3 đổi `javax.*` sang `jakarta.*`.
- **Thư viện bytecode** (Lombok, Mockito, ByteBuddy, ASM) và plugin build: nâng trước tiên.
- **Cờ JVM cũ** (CMS, `PermGen`) đã bị gỡ; GC mặc định là G1.
- **Chạy song song**, so latency, memory, GC log trước khi chuyển hết traffic.

## Tóm tắt

- 6 tháng một bản; từ Java 17, 2 năm một LTS; production dùng LTS.
- Dự án mới: Java 25 (hoặc 21).
- Các bản phân phối cùng gốc OpenJDK; khác giấy phép và lịch vá.
- Nâng cấp: thư viện bytecode trước, `jdeps` tìm API nội bộ, chạy song song.

## Câu hỏi nối tiếp

- **Vì sao phải nâng cấp nếu code vẫn chạy?** Hết hạn vá bảo mật, GC tốt hơn, image container nhỏ hơn; tính năng mới chỉ là phần thưởng.
- **Giữ môi trường nhất quán thế nào?** Ghim bản JDK trong CI và Dockerfile, ví dụ `eclipse-temurin:25-jre`.
- **Tìm chỗ dùng API nội bộ?** `jdeps --jdk-internals` trước khi nâng.
- **Bẫy:** "OpenJDK kém ổn định hơn Oracle JDK." Từ Java 11 hai bên gần như cùng mã nguồn.
