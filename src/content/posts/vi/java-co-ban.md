---
title: "Java cơ bản: JVM, JDK, các bản LTS và Java được dùng ở đâu"
description: "Java chạy như thế nào, JDK/JRE/JVM, các bản LTS từ 8 tới 25, Java được dùng ở đâu và cách cài môi trường."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [jvm, jdk, bytecode, jit, java-versions]
---

> Cụm bài **Java cơ bản**: **1. JVM và JDK** · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

Phần lớn bug "khó hiểu" ngoài production (tràn số, so sánh `Integer` bằng `==`, tiền lệch vài đồng) bắt nguồn từ phần nền của Java. Bài mở đầu này giải thích Java chạy thế nào, JDK/JRE/JVM khác nhau ra sao và cách chọn bản Java cho dự án mới. Bài tiếp theo: [Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java), kèm bộ bài tập đầu tiên.

:::summary
- `javac` dịch ra **bytecode**, JVM từng nền tảng chạy nó: chạy mọi nơi nhờ JVM.
- JVM thông dịch trước, **JIT** biên dịch code nóng: khởi động chậm, chạy lâu thì nhanh (cần warm-up).
- JVM ⊂ JRE (JVM + thư viện chuẩn) ⊂ JDK (JRE + `javac`, `jar`, `jshell`...).
- LTS: 8, 11, 17, 21, 25; từ 17 cứ 2 năm một bản, bản thường chỉ được vá 6 tháng.
- Dự án mới: LTS mới nhất thư viện đã hỗ trợ (25 hoặc 21), ghim trong build và Docker.
- Java **không thuần** OOP (8 kiểu nguyên thuỷ), và "an toàn nhờ sandbox" đã lỗi thời.

**Hình dung:** bytecode là bản nhạc; mỗi nền tảng có nhạc công (JVM) riêng, chơi vài lần là thuộc và nhanh hơn (JIT).
:::

::::sheet
### Java là gì
Java là ngôn ngữ **bậc cao**, kiểu tĩnh, ra đời năm 1995. Nó chạy mọi nơi nhờ **JVM**; code C thì phải biên dịch lại cho từng hệ điều hành.

| Tầng ngôn ngữ | Ví dụ |
| --- | --- |
| Ngôn ngữ máy (bit CPU hiểu) | `10110000 01100001` |
| Hợp ngữ (dịch bằng assembler) | `mov eax, 2` |
| Bậc cao | Java, Go, Python, C |

### Java chạy như thế nào
`javac` dịch code ra **bytecode** (lệnh trung gian, không phụ thuộc CPU). JVM thông dịch trước, rồi **JIT** biên dịch đoạn code chạy nhiều ra mã máy.

```mermaid
flowchart LR
  A["Hello.java"] -->|javac| B["Hello.class (bytecode)"]
  B --> C["JVM nạp + kiểm tra"]
  C --> D["Thông dịch"]
  D -->|code nóng| E["JIT C1/C2"]
  E --> F["Mã máy"]
  D --> F
```

### JDK, JRE và JVM
Ba lớp lồng nhau: **JVM** chạy bytecode, **JRE** thêm thư viện chuẩn để chạy app, **JDK** thêm công cụ để viết app. Lập trình viên cài JDK.

```mermaid
flowchart TD
  subgraph JDK["JDK: viết app"]
    T["javac, jar, jshell"]
    subgraph JRE["JRE: chạy app"]
      L["Thư viện chuẩn java.lang, java.util"]
      subgraph JVM["JVM"]
        V["class loader, GC, JIT"]
      end
    end
  end
```

### Các bản LTS
Cứ **6 tháng** có một bản mới, nhưng bản thường chỉ được vá tới khi bản sau ra. Doanh nghiệp đi từ **LTS** (hỗ trợ dài hạn) này sang LTS khác.

- **8**: lambda, Stream, `java.time`
- **17**: record, sealed class, switch expression
- **21**: virtual thread, pattern matching cho `switch`
- **25**: compact source file, `main` không cần `static`

### Chọn bản Java cho dự án mới
Chọn **LTS mới nhất** mà thư viện chính (Spring Boot, agent giám sát, plugin build) đã hỗ trợ, rồi **ghim** phiên bản trong build và Docker image.

| Bản | Khi nào chọn |
| --- | --- |
| 25 | Mặc định, vá lâu nhất; kiểm tra thư viện trước |
| 21 | Lựa chọn an toàn, hệ sinh thái đã chín |
| 26, 27 | Chỉ khi CI tốt, nâng cấp mỗi 6 tháng |
| 8, 11 | Chỉ hệ thống cũ; Spring Boot 3 không chạy |

### Cài môi trường
Cài **JDK** (IDE không thay được JDK), đặt `JAVA_HOME` để Maven, Gradle biết dùng JDK nào.

- Kiểm tra: `java -version` và `javac -version`
- Maven ghim bản: `<maven.compiler.release>21</maven.compiler.release>`
- Docker: `eclipse-temurin:21-jre`, đừng dùng `latest`
- Nhiều JDK: chuyển bằng SDKMAN!, jenv hoặc asdf

### Ghi nhớ
- Java chạy mọi nơi nhờ JVM, không nhờ "bậc cao".
- JVM ⊂ JRE ⊂ JDK; máy lập trình viên cần JDK.
- LTS: 8, 11, 17, 21, 25; từ 17 cứ 2 năm một bản.
- JIT: khởi động chậm, chạy lâu thì nhanh, cần warm-up.
### Điểm phỏng vấn
- JDK, JRE, JVM khác nhau thế nào? → JVM chạy, JRE thêm thư viện, JDK thêm công cụ.
- Vì sao "write once, run anywhere"? → Bytecode chung, mỗi nền tảng có JVM riêng.
- Dự án mới chọn bản nào? → LTS mới nhất thư viện đã hỗ trợ: 25 hoặc 21.
### Lỗi thường gặp
- Nói Java "thuần OOP": 8 kiểu nguyên thuỷ không phải object.
- Nói Java "an toàn nhờ sandbox": Security Manager bị vô hiệu hoá từ Java 24.
- Benchmark service Java mà không warm-up, đo nhầm lúc JIT chưa chạy.
::::

:::til["Kim tự tháp học tập" (nghe giảng nhớ 5%, dạy lại nhớ 90%) không có cơ sở khoa học]{level=junior}
Các con số kiểu nghe giảng nhớ 5%, đọc nhớ 10%, dạy lại nhớ 90% không truy được về nghiên cứu nào (hay được gán cho NTL Institute). Cách học có bằng chứng tốt là **retrieval practice** (che đáp án rồi tự trả lời) và **spaced repetition** (ôn theo khoảng cách tăng dần), nên câu hỏi phỏng vấn trong blog được gập lại.
:::

## 1. Ngôn ngữ lập trình và vị trí của Java

**Ý chính:** Java chạy được mọi nơi nhờ JVM, không nhờ "bậc cao"; code C vẫn phải biên dịch lại cho từng hệ điều hành và CPU.

| Tầng | Đặc điểm | Ví dụ |
| --- | --- | --- |
| Ngôn ngữ máy | Bit CPU hiểu trực tiếp, mỗi dòng CPU một bộ lệnh | `10110000 01100001` |
| Hợp ngữ (assembly) | Tên gợi nhớ cho lệnh máy, vẫn nghĩ tới thanh ghi; dịch bằng **assembler** | `mov eax, 2` / `add eax, 3` |
| Bậc cao | Gần ngôn ngữ tự nhiên | Java, Go, Python, C |

Công cụ dịch hợp ngữ là **assembler** (trình hợp dịch), không phải "trình biên dịch"; compiler dịch ngôn ngữ bậc cao.

### Java chạy như thế nào

**Ý chính:** `javac` dịch ra bytecode; JVM nạp, kiểm tra, thông dịch, rồi JIT biên dịch code chạy nhiều ra mã máy.

```mermaid
flowchart LR
  A[Hello.java] -->|javac| B[Hello.class<br/>bytecode]
  B --> C[JVM]
  C --> D[Class loader<br/>+ verifier]
  D --> E[Interpreter]
  E -->|code nóng| F[JIT compiler<br/>C1/C2]
  F --> G[Mã máy native]
  E --> G
```

| Khái niệm | Ý nghĩa |
| --- | --- |
| Bytecode | Lệnh trung gian, không phụ thuộc CPU; mỗi nền tảng (Windows, macOS, Linux, ARM...) có JVM riêng |
| JIT (just-in-time) | Biên dịch hot spot ra mã máy, tối ưu theo cách chương trình thật sự chạy; benchmark phải tính *warm-up* |
| `java Hello.java` | Từ Java 11, chạy thẳng chương trình một file, không cần `javac` trước |

### JDK, JRE, JVM

**Ý chính:** JVM chạy bytecode, JRE thêm thư viện chuẩn, JDK thêm công cụ để viết app.

| Thành phần | Gồm những gì | Ai cần |
| --- | --- | --- |
| JVM | Class loader, bộ thu gom rác (GC), JIT | Có sẵn trong JRE/JDK |
| JRE | JVM + thư viện chuẩn (`java.lang`, `java.util`...) | Chạy ứng dụng |
| JDK | JRE + `javac`, `jar`, `jshell`, `jdb`, `jcmd`, `jfr`... | Lập trình viên |

Từ Java 11, Oracle không phát hành JRE riêng; runtime gọn để deploy thì tự đóng gói bằng `jlink` hoặc dùng Docker image JRE của Eclipse Temurin.

### Phiên bản Java và các bản LTS

**Ý chính:** từ Java 10 (3/2018) cứ 6 tháng một bản (tháng 3 và 9); doanh nghiệp đi từ **LTS** này sang LTS khác vì bản thường chỉ được vá tới khi bản sau ra.

| LTS | Tính năng đáng nhớ |
| --- | --- |
| 8 | Lambda, Stream, `java.time` |
| 11 | `HttpClient`, `var` cho tham số lambda |
| 17 | Record, sealed class, switch expression |
| 21 | Virtual thread, pattern matching cho `switch` |
| 25 | Compact source file, `main` không cần `static` |

Trước đây 3 năm một LTS (8, 11, 17), từ Java 17 còn 2 năm. Lúc viết (11/2026), Java 26 và 27 là bản thường; LTS kế tiếp dự kiến Java 29 (9/2027).

::::deep[Cách đánh số phiên bản và bảng tính năng đầy đủ của từng LTS]
**LTS** (long-term support): bản được các hãng phát hành bản vá bảo mật trong nhiều năm. Hiểu lầm hay gặp: "JDK mới nhất là 22". Thực tế đã có LTS 25 (2025), và dự án mới nên chọn LTS mới nhất (21 hoặc 25).

Cách đánh số từng đổi vài lần, nên tài liệu cũ dễ gây rối:

- Java 1.0 tới 1.4: số phiên bản có dạng `1.x`.
- Java 5 tới 8: tên gọi bỏ số `1.`, nhưng số bên trong vẫn là `1.5` … `1.8`. Vì vậy `java -version` của Java 8 in ra `1.8.0_xxx`.
- Java 9 trở đi: chỉ còn một số (`9`, `17.0.12`, `21.0.5`). Java 9 vẫn là bản cuối của kiểu "đủ tính năng mới ra", nên câu "chu kỳ 6 tháng bắt đầu từ Java 9" trong một số tài liệu là chưa chính xác.

Số trong ngoặc là bản mà tính năng chính thức có mặt, nếu khác bản LTS đó.

| LTS | Ra mắt | Tính năng đáng nhớ |
| --- | --- | --- |
| Java 8 | 3/2014 | Lambda, Stream API, `java.time` thay cho `Date`/`Calendar`, `Optional`, default method trong interface |
| Java 11 | 9/2018 | `var` (10) và `var` cho tham số lambda, `HttpClient` chuẩn, chạy thẳng `java Hello.java`, `String.isBlank/strip/lines/repeat`, `Files.readString/writeString`. Bỏ các module Java EE và CORBA khỏi JDK; Oracle không phát hành JRE riêng nữa |
| Java 17 | 9/2021 | Switch expression (14), thông báo `NullPointerException` chi tiết (14), text block (15), record và pattern matching cho `instanceof` (16), sealed class. Đóng kín API nội bộ của JDK. Spring Boot 3 / Spring Framework 6 yêu cầu tối thiểu Java 17 |
| Java 21 | 9/2023 | Virtual thread, pattern matching cho `switch`, record pattern, sequenced collection (`getFirst()`, `reversed()`), Generational ZGC |
| Java 25 | 9/2025 | Compact source file và `main` không cần `static` (`void main() { IO.println("Hi"); }`), constructor được chạy lệnh trước `super(...)`, `import module`, scoped value, compact object header (object nhỏ hơn). Gom thêm từ 22–24: biến không tên `_` (22), Foreign Function & Memory API (22), Stream gatherer (24), virtual thread không còn bị "ghim" (pin) khi gặp `synchronized` (24) |
::::

:::tradeoff[Dự án mới nên chọn bản Java nào]{level=mid}
- **LTS mới nhất (25)**: vá lâu nhất, virtual thread không bị ghim, object header nhỏ hơn; vài thư viện, plugin build, agent giám sát (APM) có thể chưa hỗ trợ.
- **LTS liền trước (21)**: hệ sinh thái đã chín, lựa chọn an toàn.
- **Bản không LTS (26, 27)**: phải nâng cấp mỗi 6 tháng; chỉ hợp team có CI tốt.
- **Java 8/11**: chỉ còn vì hệ thống cũ; Spring Boot 3 không chạy.
:::

### Vì sao chọn Java cho backend

**Ý chính:** hệ sinh thái lớn, JVM được tối ưu gần 30 năm, kiểu tĩnh giúp refactor an toàn, tương thích ngược tốt.

Java chạy ở ngân hàng và thanh toán, big data (Hadoop, Spark, Kafka), cloud, Android và công cụ build (Maven, Gradle).

::::deep[Java được dùng ở đâu, các đặc điểm hay được nhắc và số liệu độ phổ biến]
| Lý do | Cụ thể |
| --- | --- |
| Hệ sinh thái | Spring, Hibernate, Kafka client, thư viện test; thư viện chuẩn có collection, I/O, HTTP client, ngày giờ, concurrency |
| JVM | GC hiện đại (G1, ZGC), JIT, công cụ quan sát (JFR, JMC) |
| An toàn bộ nhớ | GC thu hồi object không còn tham chiếu, luôn kiểm tra biên mảng; vẫn rò nếu giữ tham chiếu thừa, ví dụ `static Map` làm cache không giới hạn |
| Kiểu tĩnh, tương thích ngược | IDE hỗ trợ tốt, code 10 năm trước vẫn chạy, dễ tuyển người |

Java ra đời năm 1995 (Sun Microsystems), Oracle mua Sun năm 2010. Mã nguồn mở OpenJDK được nhiều hãng build lại: Temurin, Corretto, Zulu...

Ngoài backend doanh nghiệp, web server (Tomcat, Jetty) và microservice Spring:

- **Tài chính, ngân hàng, thanh toán:** core banking, hệ thống khớp lệnh chứng khoán, cổng thanh toán. Đây là nơi tính ổn định và tương thích ngược được đánh giá cao.
- **Big data và hệ phân tán:** Hadoop, Spark, Kafka, Flink, Elasticsearch, Cassandra viết bằng Java hoặc Scala và chạy trên JVM.
- **Cloud:** SDK của mọi nhà cung cấp cloud lớn; nhiều dịch vụ nội bộ của Google, Amazon, Netflix, Uber, LinkedIn chạy trên JVM.
- **Android:** Google ưu tiên Kotlin, nhưng cả hai cùng chạy trên nền tảng đó và dùng chung thư viện.
- **Công cụ cho lập trình viên:** Maven, Gradle, Jenkins, IntelliJ IDEA, Eclipse.
- **Chỗ khác:** desktop (Swing, JavaFX, nay ít dần), game (Minecraft bản Java), máy POS, thiết bị nhúng và IoT, thẻ SIM và thẻ chip ngân hàng (Java Card).

Các đặc điểm thường được nhắc khi giới thiệu Java:

- **Độc lập nền tảng:** cùng một file `.class` chạy trên mọi hệ điều hành có JVM.
- **Bền vững và an toàn (robust, secure):** kiểu tĩnh bắt nhiều lỗi lúc biên dịch; **bytecode verifier** kiểm tra file `.class` trước khi chạy; JVM kiểm tra biên mảng và ép kiểu, sai thì ném exception chứ không âm thầm đọc nhầm vùng nhớ như C; không có phép toán con trỏ.
- **Quản lý bộ nhớ tự động:** không có `free`/`delete`, nên không có lỗi giải phóng hai lần hay dùng vùng nhớ đã giải phóng.
- **Thư viện chuẩn rất lớn:** collection, I/O, mạng, HTTP client, ngày giờ, concurrency, bảo mật, chưa kể Maven Central.
- **Dễ học, làm nền cho ngôn ngữ khác:** cú pháp họ C (như C, C++, C#, JavaScript, Kotlin), không có con trỏ thô. Học Java xong chuyển sang C# hay Kotlin rất nhanh.
- **Đa luồng có sẵn** trong ngôn ngữ và thư viện chuẩn, cộng **JIT** giúp code chạy lâu thì nhanh.

Độ phổ biến: khảo sát Stack Overflow 2023 có khoảng 30% lập trình viên dùng Java, thứ 7 sau JavaScript, HTML/CSS, SQL, Python, TypeScript và Bash; TIOBE nhiều năm liền xếp Java trong nhóm đầu. Biểu đồ "ngôn ngữ được tra Google nhiều nhất 2023" hay được chia sẻ thì không rõ nguồn và cách đo. Khi dẫn số liệu (ví dụ lúc phỏng vấn), hãy nêu nguồn cụ thể kèm năm.
::::

:::pitfall["Java an toàn nhờ sandbox" là thông tin đã lỗi thời]{level=junior}
Sandbox là mô hình của applet và **Security Manager**: deprecated ở Java 17, vô hiệu hoá vĩnh viễn ở Java 24; Java ME cũng gần như không còn dùng. Nay an toàn đến từ ngôn ngữ an toàn bộ nhớ (không con trỏ thô, kiểm tra biên mảng), bytecode verifier và cách ly ở tầng hệ điều hành hay container.

Câu sai khác: Java "thuần OOP", "mọi thứ đều là object". 8 kiểu nguyên thuỷ không phải object.
:::

### Môi trường

**Ý chính:** cài JDK (không chỉ IDE), đặt `JAVA_HOME`, kiểm tra bằng `java -version` và `javac -version`, rồi ghim phiên bản.

- IDE: IntelliJ IDEA tải JDK giúp được (File → Project Structure → SDK), nhưng IDE không thay thế JDK.
- `JAVA_HOME` trỏ tới thư mục JDK; Maven, Gradle đọc nó để biết dùng JDK nào.
- Nhiều JDK: chuyển bằng SDKMAN!, jenv hoặc asdf.

::::deep[Đặt JAVA_HOME trên từng hệ điều hành và các IDE khác]
- JetBrains đã gộp IntelliJ Community và Ultimate thành một bản cài: lõi miễn phí, tính năng nâng cao trả phí.
- macOS: `export JAVA_HOME=$(/usr/libexec/java_home -v 21)`. Windows: System Properties → Environment Variables.
- Eclipse và Spring Tool Suite (bản Eclipse đóng gói sẵn cho Spring) đều miễn phí; VS Code cần cài Extension Pack for Java.
- Chọn IDE nào cũng được, miễn có gợi ý code, báo lỗi ngay khi gõ và debugger.
::::

:::tradeoff[Ghim phiên bản công cụ hay luôn dùng bản mới nhất]{level=mid}
**Ghim** JDK và công cụ build để máy bạn, đồng nghiệp, CI, Docker image chạy cùng môi trường; bug không phụ thuộc "máy ai cài bản nào". Cái giá: phải chủ động nâng cấp định kỳ (mỗi LTS mới, cộng bản vá bảo mật hằng quý).
:::

::::deep[Ghim phiên bản trong Maven, Gradle, repo và Docker]
- Maven: `<maven.compiler.release>21</maven.compiler.release>`. Gradle: `java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }`, Gradle tự tải đúng JDK nếu máy chưa có. Dự án Spring Boot chỉ cần `<java.version>21</java.version>`, parent tự đặt `maven.compiler.release`.
- File `.sdkmanrc` hoặc `.tool-versions` trong repo để SDKMAN!/asdf tự chuyển JDK khi vào thư mục.
- Docker: ghi rõ tag, ví dụ `eclipse-temurin:21-jre`, đừng dùng `latest`.
- Hiểu kỹ một phiên bản rồi nâng cấp có kế hoạch vẫn tốt hơn đuổi theo bản mới nhất mà không biết đã đổi gì.
::::

## Ghi nhớ

- [ ] Java "viết một lần, chạy mọi nơi" nhờ bytecode + JVM; C phải biên dịch lại.
- [ ] Đường đi: `Hello.java` → `javac` → bytecode → thông dịch → JIT; vì vậy cần warm-up.
- [ ] JVM ⊂ JRE ⊂ JDK; lập trình viên cài JDK.
- [ ] LTS: 8, 11, 17, 21, 25; dự án mới chọn LTS mới nhất thư viện đã hỗ trợ.
- [ ] Ghim JDK trong build và Docker, không dùng `latest`.
- [ ] "Java thuần OOP" và "an toàn nhờ sandbox" đều sai.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| bytecode | /ˈbaɪtkoʊd/ | mã trung gian mà JVM chạy | "javac compiles source code into platform-independent bytecode." |
| just-in-time compilation | /ˌdʒʌst ɪn ˈtaɪm/ | biên dịch lúc chạy (JIT) | "The JIT compiles hot methods into native code at runtime." |
| long-term support (LTS) | | bản hỗ trợ dài hạn | "We upgraded from Java 17 to the Java 21 LTS release." |
| interpreter | /ɪnˈtɜːrprətər/ | trình thông dịch | "The JVM starts in the interpreter and compiles hot methods later." |
| platform-independent | | độc lập nền tảng | "The same JAR is platform-independent as long as there's a compatible JVM." |
| warm-up | /ˈwɔːrm ʌp/ | giai đoạn khởi động để JIT tối ưu | "We send warm-up traffic before the pod receives real requests." |
| distribution | /ˌdɪstrɪˈbjuːʃn/ | bản phân phối (của OpenJDK) | "We standardized on the Temurin distribution of OpenJDK 21." |
| environment variable | /ɪnˈvaɪrənmənt/ | biến môi trường | "Maven picks the JDK from the JAVA_HOME environment variable." |
| deprecated | /ˈdeprəkeɪtɪd/ | bị đánh dấu sắp bỏ | "The Security Manager was deprecated in 17 and disabled in 24." |
| assembler | /əˈsemblər/ | trình hợp dịch (hợp ngữ → mã máy) | "An assembler translates assembly into machine code; a compiler handles high-level languages." |
| garbage collector | /ˈɡɑːrbɪdʒ kəˈlektər/ | bộ thu gom rác | "The garbage collector frees objects that are no longer reachable." |
