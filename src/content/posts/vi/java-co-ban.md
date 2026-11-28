---
title: "Java cơ bản: JVM, JDK, các bản LTS và Java được dùng ở đâu"
description: "Java chạy như thế nào, JDK/JRE/JVM, các bản LTS từ 8 tới 25 và cách chọn bản cho dự án mới với Spring Boot 4, Java được dùng ở đâu, cách cài và ghim môi trường; cách duyệt thay đổi phiên bản do AI đề xuất."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [jvm, jdk, bytecode, jit, java-versions]
---

> Cụm bài **Java cơ bản**: **1. JVM và JDK** · [2. Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java) · [3. Biến và kiểu dữ liệu](/posts/bien-va-kieu-du-lieu-java) · [4. Toán tử và rẽ nhánh](/posts/toan-tu-va-re-nhanh-java) · [5. Vòng lặp và hàm](/posts/java-co-ban-phan-2) · [6. Mảng và chuỗi](/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  A["Hello.java"] -->|"javac"| B["bytecode"]
  B --> C["JVM thông dịch"]
  C -->|"code nóng"| D["JIT ra mã máy"]
```

- `javac` dịch ra **bytecode**; mỗi nền tảng có JVM riêng chạy nó, nên một file `.class` chạy mọi nơi.
- JVM thông dịch trước, **JIT** biên dịch code nóng: khởi động chậm, chạy lâu thì nhanh (cần warm-up).
- JVM ⊂ JRE (JVM + thư viện chuẩn) ⊂ **JDK** (thêm `javac`, `jar`, `jshell`); lập trình viên cài JDK.
- **LTS**: 8, 11, 17, 21, 25; từ 17 cứ 2 năm một bản, bản thường chỉ được vá 6 tháng.
- Dự án mới: Java 25 với Spring Boot 4 (tối thiểu Java 17); ghim bản JDK trong build, CI và Docker.

**Đọc tiếp nếu:** bạn mới học Java, sắp chọn bản JDK cho service mới, hoặc từng gặp `UnsupportedClassVersionError`.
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
- Nói Java "thuần OOP": 8 kiểu nguyên thuỷ không phải object.
- Nói Java "an toàn nhờ sandbox": Security Manager bị vô hiệu hoá từ Java 24.
- Benchmark service Java mà không warm-up, đo nhầm lúc JIT chưa chạy.
::::

## 1. Vấn đề

Laptop chạy JDK 25, build và test xanh. Docker image vẫn `FROM eclipse-temurin:21-jre`, nên pod khởi động là chết với `UnsupportedClassVersionError: ... class file version 69.0, this version of the Java Runtime only recognizes class file versions up to 65.0`. Hai số đó là Java 25 và Java 21.

## 2. Ý chính

Code Java không dịch thẳng ra mã máy mà ra **bytecode**. Bytecode độc lập với hệ điều hành và CPU, nhưng gắn với phiên bản: mỗi file `.class` ghi một số "major version" (61 = Java 17, 65 = Java 21, 69 = Java 25). JVM chỉ chạy được bytecode của bản bằng hoặc cũ hơn nó.

| Nền tảng | Dịch ra | Chạy ở máy khác cần |
| --- | --- | --- |
| Java, Kotlin | bytecode | JVM cùng bản hoặc mới hơn |
| Go, C | mã máy | build lại cho từng OS và CPU |

### 2.1 Chọn bản nào?

Chọn bản Java là chọn mốc vá bảo mật và hệ sinh thái, không phải chọn tính năng.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Java 25 (LTS, 9/2025) | dự án mới; Spring Boot 4, agent giám sát, plugin build đã hỗ trợ | một thư viện bắt buộc chưa chạy được trên 25 |
| Java 21 (LTS, 9/2023) | hệ sinh thái cũ hơn, cần an toàn | cần virtual thread không bị ghim bởi `synchronized` |
| Bản thường (26, 27) | team có CI tốt, nâng cấp mỗi 6 tháng | service ít người chăm, nâng cấp theo năm |
| Java 8, 11 | hệ thống cũ đang chờ nâng cấp | mọi thứ mới: Spring Boot 3 và 4 cần tối thiểu 17 |

Bản JDK dùng để build, bản chạy trong CI và bản trong Docker image phải là **một**, ghi trong repo.

## 3. Trong Java

Kiểm JDK, đọc phiên bản bytecode, ghim bản.

```bash
java -version                 # openjdk version "25.0.1" ... (Temurin)
echo $JAVA_HOME               # Maven, Gradle đọc biến này

# Java 25: compact source file, không cần class bao ngoài
echo 'void main() { IO.println("Hi"); }' > Hello.java
java Hello.java               # chạy thẳng, không cần javac (từ Java 11)

javac Hello.java
javap -v Hello.class | grep major    # major version: 69 (= Java 25)

# pom.xml của Spring Boot: <java.version>25</java.version>
# Dockerfile: FROM eclipse-temurin:25-jre   (không dùng latest)
```

Ngôn ngữ khác: Go ghim bằng dòng `go 1.x` trong `go.mod`; Node.js bằng `engines` và `.nvmrc`.

::::deep[JDK, JIT warm-up và vài hiểu lầm]
- **JVM** gồm class loader, GC, interpreter và JIT; **JRE** thêm thư viện chuẩn; **JDK** thêm `javac`, `jar`, `jshell`, `jcmd`, `jfr`. Có nhiều bản phân phối OpenJDK (Temurin, Corretto, Zulu, Oracle); chọn một và ghim.
- JIT biên dịch theo hai tầng (C1 nhanh, rồi C2 tối ưu sâu) cho code chạy nhiều. Vì vậy benchmark phải có warm-up, và pod mới chậm vài phút đầu.
- Từ Java 10, cứ 6 tháng một bản (tháng 3 và 9). LTS kế tiếp sau 25 dự kiến là Java 29 (9/2027).
- "Java thuần OOP" sai: có kiểu nguyên thuỷ không phải object. "Java an toàn nhờ sandbox" cũng sai: Security Manager đã bị tắt vĩnh viễn (JDK 24).
- JDK 24–25 có AOT cache (JEP 483, 515) giảm thời gian khởi động và warm-up.
::::

## 4. Làm việc với AI

**Giao cho AI:** liệt kê mọi chỗ ghi phiên bản JDK (pom, Gradle, Dockerfile, CI).

**Tự kiểm trong code AI viết:**

- [ ] Build, CI và Docker image cùng một bản JDK; không còn tag `latest`.
- [ ] `java.version` khớp runtime trong image.
- [ ] Spring Boot, agent APM, plugin build có ghi hỗ trợ bản mới (tra trang chính thức, không tin lời AI).
- [ ] `javap -v` trên một class trong artifact cho đúng major version.

## 5. Bài tập

### Bài 1: Duyệt PR "nâng lên Java 25"

AI mở PR "đã nâng service lên Java 25, build xanh". Diff có hai dòng: `pom.xml` đổi `<java.version>` từ 21 sang 25, CI đổi `java-version: '21'` thành `'25'`. Dockerfile không đổi: `FROM eclipse-temurin:21-jre`. Chuyện gì xảy ra khi deploy, PR cần thêm gì?

::::deep[Lời giải Bài 1]
- Build và test chạy trên JDK 25 nên xanh, nhưng image chạy JRE 21: pod chết ngay với `UnsupportedClassVersionError` (69.0 so với 65.0).
- PR cần đổi Dockerfile sang `eclipse-temurin:25-jre` (ghim tag), đổi `.sdkmanrc` hay `.tool-versions` nếu có, và thêm bước CI chạy chính image đó (smoke test khởi động app).
- Kiểm thêm: "System Requirements" của đúng bản Spring Boot đang dùng, và agent APM trong image đã hỗ trợ 25 chưa.
::::

### Bài 2: Đọc sự cố sau deploy

Sau mỗi lần deploy, p99 của API là 900 ms trong khoảng 2 phút đầu, rồi về 40 ms. CPU pod mới lên 95% lúc đó rồi giảm. Log không lỗi, GC log bình thường. Chẩn đoán, việc làm ngay, sửa lâu dài.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** JIT warm-up. JVM mới đang thông dịch và biên dịch code nóng, CPU dồn cho JIT, request đầu chậm.
- **Ngay:** readiness probe chỉ báo sẵn sàng sau khi chạy một ít traffic warm-up; dồn traffic sang pod mới từ từ.
- **Lâu dài:** đo lại với benchmark có warm-up; cân nhắc AOT cache của JDK 24–25 để giảm thời gian khởi động và warm-up.
::::

## Tóm tắt

- JVM chỉ chạy bytecode bằng hoặc cũ hơn bản của nó.
- JIT cần warm-up: pod mới chậm vài phút đầu.
- JVM ⊂ JRE ⊂ JDK; lập trình viên cài JDK.
- LTS: 8, 11, 17, 21, 25; dự án mới chọn LTS mới nhất mà thư viện đã hỗ trợ.
- Ghim JDK trong build, CI và Docker; không dùng `latest`.

Đọc thêm: [Phần 2: Hello World và ba loại lỗi](/posts/hello-world-va-ba-loai-loi-java).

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
