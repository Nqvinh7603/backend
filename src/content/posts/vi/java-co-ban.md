---
title: "Java cơ bản: JVM, JDK, các bản LTS và Java được dùng ở đâu"
description: "Bạn chép Hello.class sang máy một người bạn thì nó không chạy, kèm hai con số 69.0 và 65.0. Đi từ lỗi đó tới JVM, JDK, cách chọn bản Java cho dự án mới, và Java đang được dùng ở đâu."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [jvm, jdk, bytecode, jit, java-versions]
---

> Cụm bài **Java cơ bản**: **1. JVM và JDK** · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

:::summary
Code Java được dịch ra bytecode, rồi một chương trình tên là JVM chạy bytecode đó. Nhờ vậy cùng một file chạy được trên Windows, Mac hay Linux, miễn là JVM ở máy kia không cũ hơn bản Java đã dịch ra nó. Mới học thì cài JDK 25. Khi làm dự án thì ghi rõ số bản này ở mọi nơi build và chạy.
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
| 8, 11 | Chỉ hệ thống cũ; Spring Boot 3 và 4 cần tối thiểu 17 |

### Cài môi trường
Cài **JDK** (IDE không thay được JDK), đặt `JAVA_HOME` để Maven, Gradle biết dùng JDK nào.

- Kiểm tra: `java -version` và `javac -version`
- Maven ghim bản: `<maven.compiler.release>25</maven.compiler.release>`
- Docker: `eclipse-temurin:25-jre`, đừng dùng `latest`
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
- Nói Java "thuần OOP": 8 primitive type không phải object.
- Nói Java "an toàn nhờ sandbox": Security Manager bị vô hiệu hoá từ Java 24.
- Benchmark service Java mà không warm-up, đo nhầm lúc JIT chưa chạy.
::::

Bạn viết chương trình Java đầu tiên, lưu thành file `Hello.java`:

```java
void main() {
    IO.println("Xin chào");
}
```

Gõ hai lệnh, màn hình hiện `Xin chào`:

```bash
javac Hello.java    # dịch, sinh ra file Hello.class
java Hello          # chạy
```

Bạn gửi `Hello.class` cho một người bạn xem thử. Máy họ cũng cài Java rồi, vậy mà `java Hello` lại báo:

```text
java.lang.UnsupportedClassVersionError: Hello has been compiled by a more recent version of the Java Runtime (class file version 69.0), this version of the Java Runtime only recognizes class file versions up to 65.0
```

69 là mã của Java 25, bản bạn đang dùng. 65 là Java 21, bản trên máy họ. Muốn hiểu vì sao chênh nhau như vậy lại không chạy được thì phải xem trong `Hello.class` có gì.

## Bên trong Hello.class

CPU chỉ hiểu bộ lệnh của riêng nó, gọi là mã máy. Code C hay Go được dịch thẳng ra mã máy, nên phải dịch riêng một bản cho Windows, một bản cho Mac, một bản cho server Linux. Việc dịch này gọi là biên dịch (compile).

Java dừng lại ở giữa đường. `javac` dịch code của bạn ra bytecode, một bộ lệnh trung gian không thuộc về CPU nào. Khi bạn gõ `java`, máy khởi động một chương trình tên là JVM (Java Virtual Machine, máy ảo Java), và JVM đọc bytecode rồi làm theo. Mỗi hệ điều hành có JVM riêng, còn file `.class` thì dùng chung. Bạn dùng Mac, người kia dùng Windows cũng không sao.

Thứ JVM để ý là số bản. Đầu mỗi file `.class` có ghi nó được dịch cho bản Java nào. JVM chạy được bytecode cùng bản hoặc cũ hơn, còn gặp bản mới hơn thì từ chối ngay, vì trong đó có thể có thứ nó chưa biết. Người bạn kia cài Java 25 là chạy được.

## Cài JDK, bản 25

Trang tải Java có ba chữ viết tắt dễ lẫn. JVM thì bạn vừa gặp. JVM kèm thư viện chuẩn, tức những đoạn code có sẵn như `IO.println`, gọi là JRE, đủ để chạy chương trình. Thêm `javac` và các công cụ cho người viết code nữa thì thành JDK. Bạn viết code nên cài JDK. Nhiều nơi cùng đóng gói JDK, mình chọn Eclipse Temurin vì miễn phí và có sẵn image cho Docker.

Về số bản, cứ sáu tháng có một bản Java mới, nhưng đa số chỉ được vá lỗi tới khi bản sau ra. Bản được vá nhiều năm gọi là LTS (long-term support, hỗ trợ dài hạn), gồm 8, 11, 17, 21 và 25. LTS tiếp theo dự kiến là 29, tháng 9/2027. Java 27 mới hơn 25 thật, nhưng dùng nó là nhận luôn việc nâng cấp sáu tháng một lần.

Vì vậy dự án mới mình chọn 25. Spring Boot 4, bộ khung làm web quen thuộc của Java, cần tối thiểu Java 17 và chạy được trên 25. Chỉ lùi về 21 khi có một thư viện bắt buộc phải dùng mà chưa chạy được trên 25.

## Phần lớn code Java chạy trên server

Java có mặt nhiều nhất ở phía sau các trang web và app: ngân hàng, ví điện tử, sàn thương mại. Kafka và Elasticsearch, hai phần mềm mà người làm backend sớm muộn cũng gặp, cũng chạy trên JVM. App Android cũng từng viết chủ yếu bằng Java, giờ phần mới thường viết bằng Kotlin.

Trên server, bạn sẽ để ý một nết của Java: vừa khởi động xong thì nó chạy chậm.

```mermaid
flowchart LR
  A["Hello.java"] -->|"javac"| B["bytecode"]
  B --> C["JVM thông dịch"]
  C -->|"code nóng"| D["JIT ra mã máy"]
```

Ban đầu JVM đọc từng lệnh bytecode rồi làm theo, gọi là thông dịch. Nó vừa chạy vừa đếm, đoạn nào được gọi nhiều thì bộ phận tên là JIT (just-in-time) dịch luôn đoạn đó ra mã máy, và từ đó đoạn ấy chạy nhanh hẳn. Quãng đầu này gọi là warm-up, đo tốc độ lúc đó thì số đo chưa nói lên điều gì.

## Gặp lại lỗi 69 và 65 khi đi làm

Laptop dùng JDK 25, test chạy qua hết. App được đóng thành Docker image, một gói gồm app và mọi thứ nó cần để chạy, nhưng trong gói vẫn là Java 21. Lên tới server, app tắt ngay lúc khởi động.

Cách tránh là ghi số bản vào những file nằm cùng code, và ghi giống nhau:

```bash
java -version                        # openjdk version "25.0.4.1" 2026-08-18 LTS
echo $JAVA_HOME                      # thư mục JDK mà Maven, Gradle sẽ dùng
javap -v Hello.class | grep major    # major version: 69

# pom.xml của Spring Boot: <java.version>25</java.version>
# Dockerfile: FROM eclipse-temurin:25-jre
```

Đừng viết `latest` trong Dockerfile, vì hôm nay nó là bản này, vài tháng sau đã là bản khác. Nhờ AI nâng bản Java thì bảo nó liệt kê mọi file có ghi số bản trước khi sửa.

Cài xong JDK, bạn có thể sang [phần 2](https://steelreed.com/posts/hello-world-va-ba-loai-loi-java/) để tự viết chương trình đầu tiên và xem nó hỏng theo mấy kiểu.

## Bài tập

### Bài 1: Duyệt PR "nâng lên Java 25"

AI mở một PR (đề nghị thay đổi code) ghi "đã nâng service lên Java 25, build xanh". Trong đó có hai dòng: `pom.xml` đổi `<java.version>` từ 21 sang 25, và máy chạy test tự động (CI) đổi `java-version: '21'` thành `'25'`. Dockerfile giữ nguyên `FROM eclipse-temurin:21-jre`. Đưa lên server thì chuyện gì xảy ra, và PR còn thiếu gì?

::::deep[Lời giải Bài 1]
Build và test chạy trên JDK 25 nên xanh. Image thì chạy Java 21, nên app tắt ngay với `UnsupportedClassVersionError`, vẫn là 69.0 so với 65.0.

PR phải đổi Dockerfile sang `eclipse-temurin:25-jre`, đổi cả `.sdkmanrc` hay `.tool-versions` nếu dự án có. Nên thêm một bước CI khởi động thử app bằng chính image đó, vì chỉ bước này mới bắt được lỗi vừa rồi.

Trước khi duyệt, mở trang "System Requirements" của đúng bản Spring Boot đang dùng để chắc nó hỗ trợ 25. Có gắn công cụ giám sát (agent APM) trong image thì kiểm cả nó.
::::

### Bài 2: Chậm hai phút sau mỗi lần deploy

Sau mỗi lần deploy, p99 của API (mức mà 99% request nhanh hơn) là 900 ms trong khoảng 2 phút đầu, rồi về 40 ms. CPU của máy mới lên 95% trong lúc đó rồi giảm. Log không có lỗi, bộ dọn bộ nhớ (GC) chạy bình thường. Chuyện gì đang xảy ra, làm gì ngay, và về lâu dài thì sao?

::::deep[Lời giải Bài 2]
Đó là warm-up. JVM mới khởi động còn đang thông dịch, CPU dồn cho JIT dịch những đoạn chạy nhiều, nên các request đầu phải chờ.

Làm ngay: cho app tự gọi thử vài trăm request trước khi báo là sẵn sàng (readiness probe), và chuyển khách sang máy mới từ từ.

Về lâu dài, thử AOT cache của JDK 24 và 25, thứ lưu lại một phần công việc khởi động để lần sau khỏi làm lại. Đo trước và sau trên chính app của bạn rồi mới quyết.
::::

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
