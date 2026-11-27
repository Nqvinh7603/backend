---
title: "LTS là gì, dự án mới chọn bản Java nào? OpenJDK, Oracle JDK, Temurin, Corretto khác nhau ra sao?"
level: mid
access: pro
order: 290
tags: [java-versions, jdk, upgrade]
posts: [java-co-ban, bien-va-kieu-du-lieu-java]
related: [jdk-jre-jvm-and-how-java-runs, jit-compilation-and-jvm-warmup, java-switch-expression-exhaustiveness]
---

## Trả lời ngắn

Java ra bản mới mỗi 6 tháng; cứ 2 năm một bản là LTS (8, 11, 17, 21, 25) được vá bảo mật nhiều năm, còn bản thường chỉ được hỗ trợ tới bản kế tiếp. Dự án mới nên chọn LTS mới nhất mà framework hỗ trợ ổn định, hiện là Java 25 (hoặc 21 nếu thư viện chưa theo kịp); Spring Boot 3 và 4 đều yêu cầu tối thiểu Java 17, và dòng 3.x đã hết hỗ trợ OSS từ 6/2026. OpenJDK là mã nguồn chung; Temurin (Eclipse Adoptium), Corretto (Amazon), Zulu, Oracle JDK đều là bản build từ đó, khác nhau chủ yếu ở giấy phép, thời gian vá và hỗ trợ thương mại.

## Giải thích sâu

### Thay đổi từ Java 8 tới 21 dùng hằng ngày

| Bản | Tính năng |
|---|---|
| 8 | lambda, Stream, `Optional`, `java.time` |
| 10–11 | `var` cho biến cục bộ, `HttpClient`, `String.isBlank/strip/lines` |
| 14–17 | switch expression, text block `"""`, record, pattern matching `instanceof`, sealed class |
| 21 | virtual thread, pattern matching cho switch, record pattern, sequenced collections |

`var` chỉ là suy luận kiểu lúc biên dịch: `var list = new ArrayList<String>()` vẫn có kiểu tĩnh `ArrayList<String>`, Java không thành ngôn ngữ kiểu động. Dùng khi vế phải đã rõ kiểu; tránh khi làm mất thông tin (`var x = service.process()`).

### Chọn bản phân phối

Oracle JDK từ 17 có giấy phép NFTC miễn phí trong thời gian giới hạn, sau đó cần trả phí cho bản vá; vì thế doanh nghiệp thường chọn Temurin hoặc Corretto (miễn phí, vá đều). Về hiệu năng, các bản build từ cùng phiên bản OpenJDK gần như giống nhau.

### Nâng cấp 8/11 lên 21

- Module system (Java 9+): các API nội bộ như `sun.misc` bị đóng gói chặt, reflection sâu cần `--add-opens`.
- Java EE bị gỡ khỏi JDK (JAXB, JAX-WS): thêm dependency; Spring Boot 3 chuyển `javax.*` sang `jakarta.*`.
- Nâng thư viện dùng bytecode (Lombok, Mockito, ByteBuddy, ASM) và plugin build trước tiên.
- Rà cờ JVM cũ đã bị gỡ (CMS, `PermGen`), GC mặc định là G1.
- Chạy song song, so sánh latency, memory, GC log trước khi chuyển hết traffic.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: lý do nâng cấp không chỉ là tính năng mà là hết hạn vá bảo mật, hiệu năng GC tốt hơn, image container nhỏ hơn.
- Dùng `jdeps --jdk-internals` để tìm chỗ phụ thuộc API nội bộ trước khi nâng.
- Ghim bản JDK trong CI và Dockerfile (ví dụ `eclipse-temurin:21-jre`) để môi trường nhất quán.
- **Hiểu lầm thường gặp:** "OpenJDK kém ổn định hơn Oracle JDK". Từ Java 11 hai bên gần như cùng mã nguồn.
