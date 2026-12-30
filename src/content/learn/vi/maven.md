---
title: Maven
goal: Dùng được một thư viện người khác viết, và biết nó từ đâu tới máy bạn.
minutes: 25
---

Một khoản chi có ghi chú `Pho bo, large`. Bạn cắt dòng bằng `split(",")` và ghi chú bị tách làm hai phần. Đọc CSV (file chữ, các cột cách nhau bằng dấu phẩy) cho đúng phải xử lý nhiều trường hợp, và đã có người viết sẵn code đó, chia sẻ miễn phí.

## Khai báo thư viện trong pom.xml

**Ghi thư viện bạn cần vào `pom.xml`, Maven tải nó về và biên dịch cùng code của bạn.**

Thư viện (library) là code viết sẵn, đóng thành file `.jar`, một gói nén chứa các file `.class`. Maven là chương trình tải thư viện và build project Java.

1. Trong IntelliJ chọn **New**, **Project**, **Java**. Đặt tên `expense-reader`, **Build system** chọn **Maven**, JDK 25, bỏ chọn **Add sample code**.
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

3. Bấm **Sync Maven Changes** ở góc khung soạn. Đây là lúc Maven tải thư viện.
4. Tạo file `expenses.csv` ngang hàng `pom.xml`:

```text
spentOn,note,amount
2026-12-20,"Pho bo, large",60000
2026-12-21,Parking,5000
```

5. Bấm chuột phải vào `src/main/java`, chọn **New**, **Java Class**, gõ `com.example.expenses.ExpenseReader`. IntelliJ tạo luôn package. Viết vào file:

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

Chạy bằng tam giác xanh. Ghi chú có dấu phẩy vẫn nguyên vẹn:

```text
Pho bo, large: 60000
Parking: 5000
Total: 65000
```

| Viết | Nghĩa là |
| --- | --- |
| `setHeader()`, `setSkipHeaderRecord(true)` | Dòng đầu là tên cột, nên lấy được `row.get("note")` |
| `total += x` | `total = total + x` |
| `groupId`, `artifactId`, `version` | Ai viết, tên gì, bản nào: toạ độ của thư viện. Ba dòng ở đầu file là của project bạn |
| `maven.compiler.release` | Phiên bản Java dùng để biên dịch |

## Tìm file .jar trong thư mục .m2 và Maven Central

**Maven tìm thư viện trong thư mục `.m2` trên máy bạn trước, chưa có thì tải từ Maven Central.**

```mermaid
flowchart LR
    A["pom.xml"] --> B["Maven"]
    B -->|"tìm trước"| C["Kho trên máy: .m2"]
    C -->|"chưa có"| D["Maven Central"]
    D -->|"tải .jar"| C
    C -->|"classpath"| E["javac và java"]
```

| Tên | Là gì |
| --- | --- |
| `.m2/repository` | Kho trong thư mục người dùng, giữ những gì đã tải |
| Maven Central | Kho thư viện Java công cộng trên mạng |
| Classpath | Danh sách nơi Java được tìm class, do Maven đưa cho `javac` và `java` |

Dòng `import` không tải gì về, nó chỉ cho phép gọi class bằng tên ngắn. Bạn khai báo một thư viện, nhưng khung **Maven**, mục **Dependencies** có ba:

```text
com.example:expense-reader:jar:1.0
\- org.apache.commons:commons-csv:jar:1.14.1:compile
   +- commons-io:commons-io:jar:2.20.0:compile
   \- commons-codec:commons-codec:jar:1.19.0:compile
```

`commons-csv` cũng có `pom.xml` riêng, khai báo rằng nó cần hai thư viện kia. Thư viện được tải theo như vậy gọi là thư viện gián tiếp (transitive dependency).

## Sửa lỗi package does not exist khi thiếu thư viện

**`package ... does not exist` nghĩa là Java không tìm thấy package đó trong classpath.**

Bạn gặp lỗi này khi xoá khối `<dependency>`, hoặc thêm nó mà quên bấm Sync:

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

| Lỗi | Cách sửa |
| --- | --- |
| `package ... does not exist` | Thêm khối `<dependency>` rồi bấm Sync. Đừng chép tay file `.jar` vào project |
| `Could not find artifact` | Toạ độ gõ sai. So từng chữ với [central.sonatype.com](https://central.sonatype.com) |

## Chạy các bước build: compile, test, package

**Build là các bước biến code thành file `.jar`. Gọi một bước là Maven chạy cả những bước đứng trước nó.**

| Bước | Việc |
| --- | --- |
| `compile` | Biên dịch `src/main/java` vào `target/classes` |
| `test` | Biên dịch và chạy test ở `src/test/java` |
| `package` | Đóng thành file `.jar` trong `target` |

Project Maven nào cũng để code ở `src/main/java`. Thư mục `target` tạo lại được bằng một lần build, nên ghi `target/` vào `.gitignore` và đừng commit nó.

## Tự làm

1. Chạy chương trình ở trên. Đúng khi dòng cuối là `Total: 65000`.
2. Xoá khối `<dependency>`, bấm Sync, chạy lại và đọc lỗi. Thêm lại khối đó rồi bấm Sync.
3. Trong khung **Maven**, mở **Lifecycle**, bấm đúp `package`. Đúng khi có file `target/expense-reader-1.0.jar`.
4. Bấm đúp `clean`: cả thư mục `target` biến mất. Chạy lại chương trình thì thư mục này được tạo lại.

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

Maven tải cả thư viện gián tiếp, tức là thư viện mà thư viện của mình cần. Khi hai thư viện cần hai bản khác nhau của cùng một thứ, Maven chỉ giữ một bản, và bạn xem được bản nào bằng `mvn dependency:tree`.
:::
