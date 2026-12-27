---
title: Maven
goal: Dùng được một thư viện người khác viết, và biết nó từ đâu tới máy bạn.
minutes: 25
---

Khoản chi có ghi chú `Pho bo, large`. Bạn cắt dòng bằng `split(",")` và ghi chú vỡ làm đôi. Ở bài dự án, bạn né bằng cách để ghi chú đứng cuối. File của người khác thì không né được. Đọc CSV cho đúng có rất nhiều trường hợp, và đã có người viết sẵn phần đó.

## Nói dễ hiểu

**Thư viện** (library) là code người khác viết sẵn cho bạn gọi, đóng thành file `.jar`: một gói nén chứa các file `.class`.

**Maven** là chương trình lo phần thư viện và phần build, tức là các bước biến code thành thứ chạy được. Bạn ghi mình cần gì vào file `pom.xml`. Maven tải về, kèm những thứ thư viện đó cần, rồi biên dịch.

`pom.xml` giống danh sách nguyên liệu: gửi danh sách là người khác tự mua đủ, không cần gửi cả túi đồ.

## Viết thử

1. Trong IntelliJ chọn **New**, **Project**, **Java**. Đặt tên `expense-reader`, mục **Build system** chọn **Maven**, JDK 25, bỏ chọn **Add sample code**.
2. Mở `pom.xml`, thay toàn bộ bằng nội dung này:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>

    <groupId>com.example</groupId>
    <artifactId>expense-reader</artifactId>
    <version>1.0</version>

    <properties>
        <maven.compiler.release>25</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>

    <dependencies>
        <dependency>
            <groupId>org.apache.commons</groupId>
            <artifactId>commons-csv</artifactId>
            <version>1.14.1</version>
        </dependency>
    </dependencies>
</project>
```

3. Bấm nút **Sync Maven Changes** vừa hiện ở góc khung soạn. Đây là lúc Maven tải thư viện.
4. Tạo file `expenses.csv` ở thư mục gốc, ngang hàng `pom.xml`:

```text
spentOn,note,amount
2026-12-20,"Pho bo, large",60000
2026-12-21,Parking,5000
```

5. Bấm chuột phải vào `src/main/java`, chọn **New**, **Java Class**, gõ `com.example.expenses.ExpenseReader`. IntelliJ tạo luôn package `com.example.expenses`. Viết vào file:

```java
package com.example.expenses;

import java.io.IOException;
import java.io.Reader;
import java.nio.file.Files;
import java.nio.file.Path;

import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVRecord;

public class ExpenseReader {

    public static void main(String[] args) throws IOException {
        CSVFormat format = CSVFormat.DEFAULT.builder().setHeader().setSkipHeaderRecord(true).get();
        long total = 0;
        try (Reader reader = Files.newBufferedReader(Path.of("expenses.csv"))) {
            for (CSVRecord row : format.parse(reader)) {
                IO.println(row.get("note") + ": " + row.get("amount"));
                total += Long.parseLong(row.get("amount"));
            }
        }
        IO.println("Total: " + total);
    }
}
```

Chạy bằng tam giác xanh:

```text
Pho bo, large: 60000
Parking: 5000
Total: 65000
```

Ghi chú có dấu phẩy vẫn nguyên vẹn.

- Ba dòng `groupId`, `artifactId`, `version` gọi là **toạ độ**: ai viết, tên gì, bản nào. Ba dòng ở đầu file là toạ độ của chính project bạn.
- `maven.compiler.release` là phiên bản Java dùng để biên dịch.
- `setHeader()` và `setSkipHeaderRecord(true)` nói rằng dòng đầu là tên cột, không phải dữ liệu. Nhờ đó `row.get("note")` lấy được theo tên.
- `total += x` là viết gọn của `total = total + x`.

## Bên trong máy

```mermaid
flowchart LR
    A["pom.xml"] --> B["Maven"]
    B -->|"tìm trước"| C["Kho trên máy: .m2"]
    C -->|"chưa có"| D["Maven Central"]
    D -->|"tải .jar"| C
    C -->|"classpath"| E["javac và java"]
```

1. Maven đọc `pom.xml` và tìm file `.jar` trong kho trên máy, thư mục `.m2/repository` ở thư mục người dùng của bạn.
2. Chưa có thì tải từ **Maven Central**, kho công cộng của thế giới Java, rồi cất vào đó.
3. Maven đưa danh sách các file `.jar` cho `javac` và `java`. Danh sách đó là **classpath**: những nơi Java tìm class. `import` không tải gì về, nó chỉ cho gọi class bằng tên ngắn.

Mở khung **Maven** ở cạnh phải, mục **Dependencies**. Bạn khai một thư viện mà có ba:

```text
com.example:expense-reader:jar:1.0
\- org.apache.commons:commons-csv:jar:1.14.1:compile
   +- commons-io:commons-io:jar:2.20.0:compile
   \- commons-codec:commons-codec:jar:1.19.0:compile
```

`commons-csv` cũng có `pom.xml` riêng, khai rằng nó cần hai thư viện kia. Thư viện kéo theo như vậy gọi là **transitive dependency**.

Maven còn chạy việc theo thứ tự cố định. Gọi một bước là chạy cả những bước đứng trước nó:

| Bước | Việc |
| --- | --- |
| `compile` | Biên dịch `src/main/java` vào `target/classes` |
| `test` | Biên dịch và chạy test ở `src/test/java` |
| `package` | Đóng thành file `.jar` trong `target` |

Ai cũng đặt code ở `src/main/java`, nên mở một project Maven lạ, bạn biết ngay tìm ở đâu.

## Chỗ hay sai

**Có `import` nhưng thiếu trong `pom.xml`**, hoặc sửa `pom.xml` xong quên bấm Sync:

```java fails
import org.apache.commons.csv.CSVFormat;

public class Main {
    public static void main(String[] args) {
        IO.println(CSVFormat.DEFAULT);
    }
}
```

```output
error: package org.apache.commons.csv does not exist
```

Class đó không nằm trong classpath. Thêm khối `<dependency>` rồi Sync, đừng tải `.jar` về chép tay vào project.

**Gõ sai toạ độ.** Maven báo `Could not find artifact` kèm toạ độ nó đã tìm. So từng chữ với trang của thư viện ở [central.sonatype.com](https://central.sonatype.com).

**Commit thư mục `target`.** Tạo lại được nó bất cứ lúc nào, nên hãy ghi `target/` vào `.gitignore`.

## Tự làm

1. Chạy chương trình ở trên. Đúng khi dòng cuối là `Total: 65000`.
2. Xoá khối `<dependency>`, bấm Sync, chạy lại và đọc lỗi. Đưa khối đó về rồi Sync.
3. Trong khung **Maven**, mở **Lifecycle**, bấm đúp `package`. Đúng khi có file `target/expense-reader-1.0.jar`.
4. Bấm đúp `clean`: cả thư mục `target` biến mất. Chạy lại chương trình, nó trở lại.

## Tự kiểm tra

::::deep[Vì sao gửi project cho người khác thì không cần kèm file `.jar` của thư viện?]
`pom.xml` đã ghi đúng tên và phiên bản. Maven trên máy họ tải đúng những file đó.
::::

::::deep[Vì sao phải ghi `version`, không để "bản mới nhất"?]
Bản mới có thể đổi cách gọi hàm. Ghi rõ thì hôm nay hay năm sau, máy bạn hay máy khác, đều build ra cùng một thứ.
::::

::::deep[Bạn xoá thư mục `.m2/repository` thì mất gì?]
Chỉ mất bản đã tải. Lần build sau Maven tải lại, cần mạng. Code của bạn không nằm ở đó.
::::

## Khi phỏng vấn hỏi

:::interview[Maven làm gì cho một project Java?]{level=junior}
**Maven tải đúng phiên bản thư viện khai trong `pom.xml`, và chạy các bước build theo một thứ tự cố định.**

Nó kéo theo cả thư viện gián tiếp. Khi hai thư viện cần hai bản khác nhau của cùng một thứ, Maven chỉ giữ một bản, và bạn xem được bản nào bằng `mvn dependency:tree`.
:::
