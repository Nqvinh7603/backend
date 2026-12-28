---
title: Ứng dụng Spring Boot đầu tiên
goal: Chạy một server web trên máy, gọi nó từ trình duyệt, và biết ai gọi hàm của bạn.
minutes: 30
---

Ở bài Web chạy thế nào, bạn viết một server trả lời đúng một request rồi thoát. Server thật phải phục vụ nhiều người cùng lúc, đọc đủ kiểu header, đổi JSON, báo lỗi cho đúng. Ứng dụng web nào cũng cần những phần đó, nên lập trình viên Java thường dùng Spring, một framework (bộ code viết sẵn làm khung cho ứng dụng).

Spring Boot được xây trên Spring. Nó chọn và cấu hình sẵn các thư viện hợp nhau, kèm luôn server web, nên tạo project xong là chạy được ngay.

## Tạo project Spring Boot và chạy endpoint /hello

Mở [start.spring.io](https://start.spring.io) và chọn như sau, mục khác giữ nguyên:

- Project: **Maven**
- Spring Boot: 4.2.1, hoặc bản 4.2 mới hơn không có chữ SNAPSHOT
- Group: `com.example`, Artifact: `expenses`
- Java: **25** (trang chọn sẵn 17, nhớ đổi)
- Dependencies: **Spring Web**

Bấm **Generate**, giải nén, mở thư mục `expenses` bằng IntelliJ rồi chờ Maven tải xong. File `pom.xml` khai báo thư viện, như ở bài Maven. Hàm `main` nằm ở `ExpensesApplication.java`, cài đặt của ứng dụng nằm ở `application.properties`. Hai file `mvnw`, `mvnw.cmd` giúp chạy Maven mà không cần cài, lần đầu chúng tự tải Maven về.

Tạo class `HelloController` cùng package với `ExpensesApplication`. Nó có một endpoint (đường dẫn nhận request) là `/hello`:

```java
package com.example.expenses;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HelloController {

    @GetMapping("/hello")
    public String hello() {
        return "Hello from the expense tracker";
    }
}
```

Bấm tam giác xanh trong `ExpensesApplication`, hoặc gõ `./mvnw spring-boot:run` ở thư mục project (Windows: `.\mvnw.cmd spring-boot:run`). Trong log có hai dòng này, với Tomcat là tên của server web đi kèm:

```text
Tomcat started on port 8080 (http) with context path '/'
Started ExpensesApplication in 0.65 seconds (process running for 0.813)
```

Mở `http://localhost:8080/hello` trong trình duyệt:

```text
Hello from the expense tracker
```

Chương trình không thoát, vì nó đang chờ request tiếp theo. Muốn dừng thì bấm ô vuông đỏ hay `Ctrl + C` trong Terminal. Quên dừng mà bấm chạy lần nữa, bản mới không mở được cổng vì bản cũ đang dùng:

```text
Web server failed to start. Port 8080 was already in use.
```

Tìm bản cũ đang chạy, dừng nó, rồi chạy lại.

## Spring tìm và gọi hàm của bạn nhờ annotation

Không chỗ nào trong code của bạn có `new HelloController()` hay `hello()`. Trước giờ code của bạn gọi thư viện, còn ở đây Spring gọi ngược lại code của bạn. Nó tìm ra hàm nhờ các chữ bắt đầu bằng `@`.

Chữ đó gọi là annotation, tức thông tin ghi thêm vào class hoặc hàm. Annotation không tự chạy gì, phải có chương trình đọc nó, như trình biên dịch đọc `@Override`. Ở đây Spring đọc các annotation lúc ứng dụng khởi động.

Spring bắt đầu từ `@SpringBootApplication` trên `ExpensesApplication`, và tìm các class có annotation trong package đó và các package con. Gặp `@RestController` thì nó tạo một object của class, và sẽ ghi kết quả các hàm trả về vào body của response. Gặp `@GetMapping("/hello")` thì nó thêm một dòng vào bảng đường dẫn: có request `GET /hello` thì gọi hàm này.

Vì vậy, nếu đặt controller ở `com.example.web`, nằm ngoài `com.example.expenses`, thì Spring không tìm thấy nó. Ứng dụng vẫn chạy, không báo lỗi gì, nhưng gọi `/hello` thì nhận 404.

`@SpringBootApplication` còn bật phần tự cấu hình (auto-configuration). Spring Boot xem classpath (các class và thư viện chương trình dùng được), thấy có Tomcat và Spring MVC (phần web của Spring) nên tự bật một server ở cổng 8080. Hai thứ đó vào project qua đoạn này trong `pom.xml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc</artifactId>
</dependency>
```

Đây là một starter, tức thư viện dùng để kéo theo một nhóm thư viện hợp nhau. Nó không cần `version`, vì khối `<parent>` ở đầu file đã chọn sẵn phiên bản.

## DispatcherServlet chuyển request tới đúng controller

```mermaid
flowchart LR
    A["Trình duyệt"] -->|"GET /hello"| B["Tomcat, cổng 8080"]
    B --> C["DispatcherServlet"]
    C -->|"tra bảng, gọi hàm"| D["HelloController"]
    D -->|"chuỗi trả về"| C
```

Tomcat đọc byte từ mạng thành request. DispatcherServlet là một object của Spring nhận mọi request, tra bảng đường dẫn rồi gọi đúng hàm. Đoạn code dưới đây mô phỏng việc tra bảng bằng `Map`, với `() -> …` là lambda không nhận tham số nào:

```java run
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Main {
    interface Handler {
        String handle();
    }

    public static void main(String[] args) {
        Map<String, Handler> table = new HashMap<>();
        table.put("GET /hello", () -> "Hello from the expense tracker");

        for (String request : List.of("GET /hello", "GET /nothing")) {
            Handler handler = table.get(request);
            if (handler == null) {
                IO.println(request + ": 404");
            } else {
                IO.println(request + ": 200 " + handler.handle());
            }
        }
    }
}
```

```output
GET /hello: 200 Hello from the expense tracker
GET /nothing: 404
```

## Tự làm

1. Làm theo phần trên tới khi thấy câu chào.
2. Chạy `curl -i http://localhost:8080/hello` (Windows: `curl.exe`). `-i` in cả header. Đúng khi dòng đầu có `200`.
3. Mở `http://localhost:8080/nothing`: trang lỗi có `status=404`.
4. Thêm hàm `about()` với `@GetMapping("/about")`, trả về một câu của bạn. Gọi ngay thì nhận 404, chạy lại ứng dụng thì nhận 200, vì Spring chỉ tạo bảng đường dẫn lúc khởi động.
5. Thêm dòng `server.port=8081` vào `application.properties`, chạy lại, xem dòng `Tomcat started` đổi số. Xong thì xoá dòng đó.
6. Lưu lại bằng một commit: `git init`, `git add .`, `git commit -m "Ứng dụng Spring Boot đầu tiên"`. Project đã có sẵn `.gitignore`.

Các bài sau xây tiếp trên project này.

## Tự kiểm tra

::::deep[Bạn không viết `new HelloController()` ở đâu cả. Ai tạo object đó, lúc nào?]
Spring tạo object đó một lần, lúc khởi động, vì thấy annotation `@RestController` trên class.
::::

::::deep[Bỏ `@RestController` nhưng giữ `@GetMapping` thì gọi `/hello` ra gì?]
404. Spring không tạo object của class này nên cũng không đọc annotation trên các hàm của nó.
::::

::::deep[Vì sao chương trình không tự kết thúc sau khi `main` chạy hết?]
Tomcat vẫn đang chờ request trên một thread (luồng chạy) khác. Chương trình Java chỉ tự kết thúc khi các thread như vậy đã dừng.
::::

## Khi phỏng vấn hỏi

:::interview[Spring và Spring Boot khác nhau thế nào?]{level=junior}
**Spring là framework tạo và kết nối các object, có sẵn phần làm web và truy cập dữ liệu. Spring Boot cấu hình sẵn Spring và kèm luôn server web.**

Spring Boot xem classpath để biết bạn cần gì: có Spring MVC và Tomcat thì bật server web. Nếu bạn tự khai báo một object, Spring Boot thường dùng nó thay cho cấu hình mặc định.
:::
