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

> Cụm bài **Java cơ bản**: **1. JVM và JDK** · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java) · [7. Console và file text](/posts/doc-ghi-file-java) · [8. Byte stream và serialization](/posts/byte-stream-va-serialization)

Muốn viết backend bằng Java (Spring Boot, microservice, batch job...) thì trước hết phải nắm chắc phần nền: chương trình Java chạy như thế nào, dữ liệu nằm trong bộ nhớ ra sao, phép tính nào âm thầm sai. Mấy thứ này nhìn thì đơn giản, nhưng phần lớn bug "khó hiểu" ngoài production (tràn số, so sánh `Integer` bằng `==`, tiền bị lệch vài đồng) đều bắt nguồn từ đây.

Đây là bài mở đầu của cụm **Java cơ bản**, không cần đọc gì trước. Bài này gồm: Java đứng ở đâu so với các ngôn ngữ khác, JVM chạy code thế nào, JDK/JRE/JVM, các bản LTS từ Java 8 tới 25, Java được dùng ở đâu và cài đặt môi trường. Bài tiếp theo là [Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java), kèm bộ bài tập đầu tiên.

:::til["Kim tự tháp học tập" (nghe giảng nhớ 5%, dạy lại nhớ 90%) không có cơ sở khoa học]{level=junior}
Buổi mở đầu khoá học có dùng hình "kim tự tháp học tập": nghe giảng nhớ 5%, đọc nhớ 10%, …, dạy lại người khác nhớ 90%. Các con số này không truy được về nghiên cứu nào (hay được gán cho NTL Institute) và bị giới nghiên cứu giáo dục xem là một huyền thoại. Hai cách học có bằng chứng tốt là **retrieval practice** (tự kiểm tra: che đáp án rồi tự trả lời) và **spaced repetition** (ôn lại theo khoảng cách tăng dần). Đó là lý do câu hỏi phỏng vấn trong blog này được gập lại: đọc câu hỏi, tự trả lời thành tiếng, rồi mới mở đáp án.
:::

## 1. Ngôn ngữ lập trình và vị trí của Java

Phần mềm chỉ là một chuỗi lệnh bảo máy tính phải làm gì. Có ba "tầng" ngôn ngữ:

| Tầng | Đặc điểm | Ví dụ |
| --- | --- | --- |
| Ngôn ngữ máy | Chuỗi bit mà CPU hiểu trực tiếp, mỗi dòng CPU một bộ lệnh khác nhau | `10110000 01100001` |
| Hợp ngữ (assembly) | Tên gợi nhớ cho từng lệnh máy, vẫn phải hiểu thanh ghi, bộ nhớ. Cần **assembler** để dịch ra mã máy | `mov eax, 2` / `add eax, 3` |
| Ngôn ngữ bậc cao | Gần ngôn ngữ tự nhiên, không phải nghĩ tới thanh ghi | Java, Go, Python, C |

Slide gọi công cụ dịch hợp ngữ là "trình biên dịch". Tên đúng là **assembler** (trình hợp dịch); compiler là thứ dịch ngôn ngữ bậc cao.

Một chỗ cần nói cho đúng: "viết một lần, chạy mọi nơi" (*write once, run anywhere*) **không phải** tính chất chung của ngôn ngữ bậc cao. Code C phải biên dịch lại cho từng hệ điều hành và kiến trúc CPU. Java làm được việc đó là nhờ **JVM**.

### Java chạy như thế nào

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

- `javac` dịch mã nguồn sang **bytecode**: một tập lệnh trung gian, không phụ thuộc CPU.
- JVM của từng nền tảng (Windows, macOS, Linux, ARM...) nạp và chạy bytecode đó. Lúc đầu JVM thông dịch; đoạn code nào chạy nhiều (hot spot) sẽ được **JIT** biên dịch thành mã máy và tối ưu dựa trên cách chương trình thực sự chạy. Vì vậy Java "khởi động chậm, chạy lâu thì nhanh", và người ta hay nói tới chuyện *warm-up* khi benchmark.
- Từ Java 11 có thể chạy thẳng `java Hello.java` mà không cần gọi `javac` trước (chương trình một file).

### JDK, JRE, JVM

| Thành phần | Gồm những gì | Ai cần |
| --- | --- | --- |
| JVM | Máy ảo chạy bytecode: class loader, bộ thu gom rác (GC), JIT | Có sẵn trong JRE/JDK |
| JRE | JVM + thư viện chuẩn (`java.lang`, `java.util`...) | Chạy ứng dụng |
| JDK | JRE + công cụ phát triển: `javac`, `jar`, `jshell`, `jdb`, `jcmd`, `jfr`... | Lập trình viên |

Từ Java 11, Oracle không phát hành JRE riêng nữa. Muốn có runtime gọn để deploy thì dùng `jlink` tự đóng gói, hoặc dùng Docker image JRE của Eclipse Temurin.

### Phiên bản Java và các bản LTS

Cách đánh số phiên bản từng đổi vài lần, nên đọc tài liệu cũ dễ bị rối:

- Java 1.0 tới 1.4: số phiên bản có dạng `1.x`.
- Java 5 tới 8: tên gọi bỏ số `1.`, nhưng số phiên bản bên trong vẫn là `1.5` … `1.8`. Vì vậy `java -version` của Java 8 vẫn in ra `1.8.0_xxx`.
- Java 9 trở đi: chỉ còn một số (`9`, `17.0.12`, `21.0.5`). Từ **Java 10 (3/2018)**, cứ 6 tháng có một bản mới vào tháng 3 và tháng 9. Java 9 vẫn là bản cuối của kiểu "đủ tính năng mới ra", nên câu "chu kỳ 6 tháng bắt đầu từ Java 9" trong một số tài liệu là chưa chính xác.

Phần lớn các bản chỉ được cập nhật trong 6 tháng, tới khi bản kế tiếp ra. Một số bản được chọn làm **LTS** (long-term support): các hãng phát hành bản vá bảo mật cho nó trong nhiều năm, nên doanh nghiệp chỉ nâng cấp từ LTS này sang LTS khác. Trước đây cứ 3 năm có một bản LTS (8, 11, 17), từ Java 17 thì rút còn 2 năm.

| LTS | Ra mắt | Tính năng đáng nhớ (số trong ngoặc là bản mà tính năng chính thức có mặt, nếu khác bản LTS đó) |
| --- | --- | --- |
| Java 8 | 3/2014 | Lambda, Stream API, `java.time` thay cho `Date`/`Calendar`, `Optional`, default method trong interface |
| Java 11 | 9/2018 | `var` (10) và `var` cho tham số lambda, `HttpClient` chuẩn, chạy thẳng `java Hello.java`, `String.isBlank/strip/lines/repeat`, `Files.readString/writeString`. Bỏ các module Java EE và CORBA khỏi JDK; Oracle không phát hành JRE riêng nữa |
| Java 17 | 9/2021 | Switch expression (14), thông báo `NullPointerException` chi tiết (14), text block (15), record và pattern matching cho `instanceof` (16), sealed class. Đóng kín API nội bộ của JDK. Spring Boot 3 / Spring Framework 6 yêu cầu tối thiểu Java 17 |
| Java 21 | 9/2023 | Virtual thread, pattern matching cho `switch`, record pattern, sequenced collection (`getFirst()`, `reversed()`), Generational ZGC |
| Java 25 | 9/2025 | Compact source file và `main` không cần `static` (`void main() { IO.println("Hi"); }`), constructor được chạy lệnh trước `super(...)`, `import module`, scoped value, compact object header (object nhỏ hơn). Gom thêm từ 22–24: biến không tên `_` (22), Foreign Function & Memory API (22), Stream gatherer (24), virtual thread không còn bị "ghim" (pin) khi gặp `synchronized` (24) |

Thời điểm viết bài (11/2026), Java 26 và 27 đã ra nhưng là bản thường; bản LTS kế tiếp dự kiến là Java 29 (9/2027).

:::tradeoff[Dự án mới nên chọn bản Java nào]{level=mid}
- **LTS mới nhất (25)**: được vá lâu nhất, có virtual thread không bị ghim và object header nhỏ hơn. Cái giá là một số thư viện, plugin build hoặc agent giám sát (APM) có thể chưa hỗ trợ ngay; cần kiểm tra trước.
- **LTS liền trước (21)**: hệ sinh thái đã chín, hầu như mọi thư viện đều chạy tốt. Lựa chọn an toàn nếu công ty chưa sẵn sàng với 25.
- **Bản không LTS (26, 27)**: có tính năng mới nhất, nhưng phải nâng cấp mỗi 6 tháng để còn được vá. Chỉ hợp khi team có CI tốt và chủ động nâng cấp liên tục.
- **Java 8/11**: chỉ còn lý do là hệ thống cũ chưa nâng cấp kịp. Spring Boot 3 đã không chạy được trên chúng.
:::

### Vì sao chọn Java cho backend

- Hệ sinh thái rất lớn: Spring, Hibernate, Kafka client, các thư viện test...
- JVM đã được tối ưu suốt gần 30 năm: GC hiện đại (G1, ZGC), JIT, công cụ quan sát (JFR, JMC).
- Kiểu tĩnh, nên refactor codebase lớn an toàn hơn, IDE hỗ trợ tốt.
- Tương thích ngược tốt, nhiều doanh nghiệp lớn đang dùng, nhu cầu tuyển dụng cao.
- Java ra đời năm 1995 (Sun Microsystems), Oracle mua lại Sun năm 2010. Bản phân phối mã nguồn mở OpenJDK được nhiều hãng build lại: Temurin, Corretto, Zulu...

**Slide cũ cần cập nhật:** slide ghi "JDK mới nhất là 22". Java ra bản mới mỗi 6 tháng, và cứ 2 năm có một bản LTS: 17 (2021), 21 (2023), 25 (2025). Dự án mới nên chọn bản LTS mới nhất (21 hoặc 25). Ngoài ra, slide gọi Java là "thuần hướng đối tượng". Thực ra Java **không thuần** OOP, vì có 8 kiểu nguyên thuỷ không phải object.

Java được dùng ở đâu, ngoài backend doanh nghiệp, web server (Tomcat, Jetty) và microservice Spring:

- **Tài chính, ngân hàng, thanh toán:** core banking, hệ thống khớp lệnh chứng khoán, cổng thanh toán. Đây là nơi tính ổn định và tương thích ngược của Java được đánh giá cao.
- **Big data và hệ phân tán:** Hadoop, Spark, Kafka, Flink, Elasticsearch, Cassandra viết bằng Java hoặc Scala và chạy trên JVM.
- **Cloud:** SDK của mọi nhà cung cấp cloud lớn, và nhiều dịch vụ nội bộ của các công ty như Google, Amazon, Netflix, Uber, LinkedIn chạy trên JVM.
- **Android:** Google ưu tiên Kotlin, nhưng cả hai cùng chạy trên nền tảng đó và dùng chung thư viện.
- **Công cụ cho lập trình viên:** Maven, Gradle, Jenkins, IntelliJ IDEA, Eclipse.
- **Những chỗ khác:** ứng dụng desktop (Swing, JavaFX, nay ít dần), game (Minecraft bản Java), máy bán hàng POS, thiết bị nhúng và IoT, thẻ SIM và thẻ chip ngân hàng (Java Card).

Các đặc điểm thường được nhắc tới khi giới thiệu Java:

- **Độc lập nền tảng:** cùng một file `.class` chạy được trên mọi hệ điều hành có JVM.
- **Bền vững và an toàn (robust, secure):** kiểu tĩnh bắt nhiều lỗi lúc biên dịch; **bytecode verifier** kiểm tra file `.class` trước khi chạy; JVM luôn kiểm tra biên mảng và ép kiểu, truy cập sai thì ném exception chứ không âm thầm đọc nhầm vùng nhớ như C; không có phép toán con trỏ.
- **Quản lý bộ nhớ tự động:** garbage collector (GC) thu hồi object không còn ai tham chiếu. Không có `free`/`delete`, nên không có lỗi kiểu giải phóng hai lần hay dùng vùng nhớ đã giải phóng. Rò rỉ bộ nhớ vẫn xảy ra được nếu bạn giữ tham chiếu không cần thiết, ví dụ một `static Map` làm cache không giới hạn.
- **Thư viện chuẩn rất lớn:** collection, I/O, mạng, HTTP client, ngày giờ, concurrency, bảo mật đều có sẵn trong JDK, chưa kể hệ sinh thái Maven Central.
- **Dễ học, làm nền cho ngôn ngữ khác:** cú pháp họ C (giống C, C++, C#, JavaScript, Kotlin), không có con trỏ thô hay quản lý bộ nhớ thủ công. Học Java xong chuyển sang C# hay Kotlin rất nhanh.
- **Đa luồng có sẵn** trong ngôn ngữ và thư viện chuẩn, cộng với **JIT** giúp code chạy lâu thì nhanh.

Về độ phổ biến: trong khảo sát Stack Overflow 2023, khoảng 30% lập trình viên trả lời là có dùng Java, xếp thứ 7 sau JavaScript, HTML/CSS, SQL, Python, TypeScript và Bash; chỉ số TIOBE nhiều năm liền xếp Java trong nhóm đầu. Slide có dùng biểu đồ "ngôn ngữ được tra Google nhiều nhất 2023" nhưng không rõ nguồn và cách đo. Khi cần dẫn số liệu (ví dụ lúc phỏng vấn), hãy nêu một nguồn cụ thể kèm năm, như khảo sát Stack Overflow hay TIOBE.

:::pitfall["Java an toàn nhờ sandbox" là thông tin đã lỗi thời]{level=junior}
Nhiều tài liệu cũ liệt kê "security sandbox" là một tính năng của Java. Đó là mô hình của applet và **Security Manager**: Security Manager bị đánh dấu deprecated ở Java 17 và bị vô hiệu hoá vĩnh viễn ở Java 24. Java ME cho thiết bị nhúng cũng gần như không còn dùng. Ngày nay độ an toàn của Java đến từ chỗ khác: ngôn ngữ an toàn bộ nhớ (không có con trỏ thô, luôn kiểm tra biên mảng), bytecode verifier, và việc cách ly ở tầng hệ điều hành hay container. Một chỗ khác cũng hay bị nói sai: "mọi thứ trong Java đều là object". 8 kiểu nguyên thuỷ không phải object.
:::

### Môi trường

- IDE: IntelliJ IDEA. JetBrains đã gộp bản Community và Ultimate thành một bản cài duy nhất: phần lõi miễn phí, tính năng nâng cao cần trả phí. IntelliJ có thể tải JDK giúp bạn (File → Project Structure → SDK), nhưng bản thân IDE không thay thế JDK.
- Có nhiều JDK trên máy thì dùng SDKMAN!, jenv hoặc asdf để chuyển qua lại.
- Kiểm tra: `java -version`, `javac -version`.

- Cài JDK xong thì đặt biến môi trường `JAVA_HOME` trỏ tới thư mục JDK (macOS: `export JAVA_HOME=$(/usr/libexec/java_home -v 21)`; Windows: System Properties → Environment Variables). Maven, Gradle và nhiều công cụ khác đọc biến này để biết dùng JDK nào.
- IDE khác: Eclipse và Spring Tool Suite (bản Eclipse đóng gói sẵn cho Spring) đều miễn phí; VS Code cần cài thêm Extension Pack for Java. Chọn IDE nào cũng được, miễn có gợi ý code, báo lỗi ngay khi gõ và debugger.

:::tradeoff[Ghim phiên bản công cụ hay luôn dùng bản mới nhất]{level=mid}
Học hoặc làm dự án thì nên **ghim** phiên bản JDK và công cụ build, để mọi máy (máy bạn, máy đồng nghiệp, CI, Docker image) chạy cùng một môi trường và bug không phụ thuộc vào "máy ai cài bản nào":

- Maven: `<maven.compiler.release>21</maven.compiler.release>`. Gradle: `java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }`, Gradle tự tải đúng JDK nếu máy chưa có.
- File `.sdkmanrc` hoặc `.tool-versions` trong repo để SDKMAN!/asdf tự chuyển JDK khi vào thư mục.
- Docker: ghi rõ tag, ví dụ `eclipse-temurin:21-jre`, đừng dùng `latest`.

Cái giá là phải chủ động nâng cấp định kỳ (ví dụ mỗi bản LTS mới, cộng các bản vá bảo mật hằng quý) thay vì "tự nhiên được cập nhật". Hiểu kỹ một phiên bản rồi nâng cấp có kế hoạch vẫn tốt hơn đuổi theo bản mới nhất mà không biết đã thay đổi gì.
:::

## Câu hỏi phỏng vấn

### Junior

:::interview[JDK, JRE và JVM khác nhau thế nào?]{level=junior}
JVM là máy ảo chạy bytecode. JRE gồm JVM và thư viện chuẩn, đủ để chạy ứng dụng. JDK gồm JRE và các công cụ phát triển (`javac`, `jar`, `jshell`, `jcmd`...). Lập trình viên cài JDK; server production chỉ cần runtime, có thể tự đóng gói bằng `jlink`.
:::

:::interview[Vì sao Java được gọi là "write once, run anywhere"?]{level=junior}
`javac` dịch code ra bytecode không phụ thuộc nền tảng. Mỗi hệ điều hành và kiến trúc CPU có JVM riêng để chạy bytecode đó. Chỉ cần đóng gói một lần (file JAR), chạy được trên mọi máy có JVM tương thích.
:::

:::interview[Ngoài backend, Java được dùng ở đâu? Điều gì làm nó phổ biến trong doanh nghiệp?]{level=junior}
Java chạy ở hệ thống ngân hàng và thanh toán, big data (Hadoop, Spark, Kafka), Android, công cụ build (Maven, Gradle), thiết bị nhúng và thẻ chip (Java Card). Doanh nghiệp chọn nó vì JVM chạy được trên mọi nền tảng, bộ nhớ được GC quản lý và mảng luôn được kiểm tra biên (ít lỗi nghiêm trọng kiểu tràn bộ đệm), thư viện chuẩn và hệ sinh thái rất lớn, tương thích ngược tốt nên code viết 10 năm trước vẫn chạy, và dễ tuyển người.
:::

### Mid

:::interview[LTS là gì? Dự án mới bạn chọn bản Java nào?]{level=mid}
LTS (long-term support) là bản được các hãng vá bảo mật trong nhiều năm; bản thường chỉ được vá 6 tháng tới khi bản sau ra. Hiện có 8, 11, 17, 21, 25, và từ 17 thì cứ 2 năm có một bản LTS. Dự án mới mình chọn LTS mới nhất mà các thư viện chính (Spring Boot, agent giám sát, plugin build) đã hỗ trợ: thường là 25, hoặc 21 nếu hệ sinh thái của team chưa sẵn sàng. Đồng thời ghim phiên bản trong Maven/Gradle và Docker image.
:::

:::interview[Kể vài thay đổi từ Java 8 tới 21 mà bạn dùng hằng ngày.]{level=mid}
`var` (10); `HttpClient`, `String.isBlank/strip/lines`, `Files.readString` (11); switch expression và thông báo NPE chi tiết (14); text block (15); record và pattern matching cho `instanceof` (16); sealed class (17); virtual thread, pattern matching cho `switch`, record pattern và sequenced collection (21). Câu trả lời tốt nên kèm ví dụ: record thay cho DTO viết tay, switch trên sealed interface để compiler bắt thiếu trường hợp, virtual thread cho service chủ yếu chờ I/O.
:::

:::interview[OpenJDK, Oracle JDK, Temurin, Corretto khác nhau thế nào?]{level=mid}
OpenJDK là mã nguồn mở của Java. Oracle JDK, Eclipse Temurin, Amazon Corretto, Azul Zulu, Microsoft Build of OpenJDK... đều là các bản build từ mã nguồn đó, khác nhau ở giấy phép, thời gian hỗ trợ bản vá và vài công cụ đi kèm. Về hành vi, chúng gần như giống nhau vì đều phải qua bộ kiểm thử tương thích (TCK). Trong doanh nghiệp, người ta thường chọn Temurin hoặc Corretto để khỏi phải lo về giấy phép, và chọn theo nền tảng đang chạy (ví dụ Corretto trên AWS).
:::

### Senior

:::interview[JIT là gì và ảnh hưởng thế nào tới benchmark hoặc lúc mới khởi động service?]{level=senior}
JVM thông dịch bytecode trước, đếm số lần mỗi method chạy, rồi biên dịch các method nóng ra mã máy (C1 nhanh, C2 tối ưu sâu hơn, kết hợp inlining và escape analysis). Vì vậy vài giây đầu service chậm hơn hẳn. Benchmark phải có pha warm-up (dùng JMH), deploy nên có readiness probe hoặc warm-up traffic. Muốn khởi động nhanh hơn có thể dùng CDS/AppCDS, GraalVM native image, hoặc CRaC.
:::

:::interview[Nâng cấp một service từ Java 8 hoặc 11 lên 21 cần lưu ý những gì?]{level=senior}
- **API bị gỡ:** JAXB, JAX-WS, CORBA không còn trong JDK từ 11, phải thêm dependency riêng. Lên Spring Boot 3 còn phải đổi `javax.*` thành `jakarta.*`.
- **Đóng kín API nội bộ (16, 17):** thư viện dùng reflection vào nội bộ JDK sẽ lỗi, nên phải nâng cấp Lombok, Mockito, ByteBuddy, các agent APM, hoặc tạm dùng `--add-opens`.
- **Công cụ hỗ trợ:** `jdeps --jdk-internals` tìm chỗ dùng API nội bộ, `jdeprscan` tìm API sắp bị gỡ.
- **Thay đổi khi chạy:** GC mặc định là G1, JVM nhận biết giới hạn CPU/RAM của container, UTF-8 là charset mặc định từ 18. Cần đo lại bộ nhớ và độ trễ trên môi trường giống production.
- **Cách làm:** nâng cấp từng bước (build bằng JDK mới trước, rồi mới bật tính năng mới), chạy toàn bộ test, canary deploy, và theo dõi GC log, p99 latency.
:::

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

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
