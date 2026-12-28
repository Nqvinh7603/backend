---
title: Ứng dụng Spring Boot đầu tiên
goal: Chạy một server web trên máy, gọi nó từ trình duyệt, và biết ai gọi hàm của bạn.
minutes: 30
---

Ở bài Web chạy thế nào, bạn viết một server trả lời đúng một request rồi thoát. Server thật phải phục vụ nhiều người cùng lúc, đọc đủ kiểu header, đổi JSON, báo lỗi cho đúng. Ứng dụng nào cũng cần y hệt phần đó, nên trong Java người ta dùng chung một bộ viết sẵn tên là Spring.

Spring Boot là lớp đặt lên trên Spring. Nó chọn sẵn các thư viện hợp nhau, cấu hình sẵn, kèm luôn server web, để bạn chạy được ngay từ hôm đầu.

## Chạy lên trước đã

Mở [start.spring.io](https://start.spring.io) và chọn như sau, mục khác giữ nguyên:

- Project: **Maven**
- Spring Boot: 4.2.1, hoặc bản 4.2 mới hơn không có chữ SNAPSHOT
- Group: `com.example`, Artifact: `expenses`
- Java: **25** (trang chọn sẵn 17, nhớ đổi)
- Dependencies: **Spring Web**

Bấm **Generate**, giải nén, mở thư mục `expenses` bằng IntelliJ rồi chờ Maven tải xong. `pom.xml` thì bạn biết rồi. Hàm `main` nằm ở `ExpensesApplication.java`, cài đặt của ứng dụng nằm ở `application.properties`. Hai file `mvnw`, `mvnw.cmd` để chạy Maven mà không cần cài, lần đầu chúng tự tải Maven về.

Tạo class `HelloController` cùng package với `ExpensesApplication`:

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

Chương trình không thoát, vì nó đang chờ request tiếp theo. Muốn dừng thì bấm ô vuông đỏ hay `Ctrl + C` trong Terminal. Quên dừng mà bấm chạy lần nữa, bản mới sẽ không mở được cổng:

```text
Web server failed to start. Port 8080 was already in use.
```

Tìm bản cũ đang chạy, dừng nó, rồi chạy lại.

## Ai đã gọi hàm hello

Không chỗ nào trong code của bạn có `new HelloController()` hay `hello()`. Trước giờ code của bạn gọi thư viện, còn ở đây thư viện gọi ngược lại code của bạn. Nó tìm ra hàm nhờ các chữ bắt đầu bằng `@`.

Chữ đó gọi là annotation, một cái nhãn dán lên code. Nhãn không tự làm gì, phải có ai đó đọc nó, như trình biên dịch đọc `@Override`. Ở đây người đọc là Spring, vào lúc khởi động.

Nó bắt đầu từ `@SpringBootApplication` trên `ExpensesApplication`, và tìm các class có nhãn trong package đó trở vào. Gặp `@RestController` thì nó tạo một object của class, và nhớ rằng kết quả các hàm sẽ được ghi vào body của response. Gặp `@GetMapping("/hello")` thì nó ghi thêm một dòng vào bảng: `GET /hello` thì gọi hàm này.

Để ý chỗ "trong package đó trở vào". Đặt controller ở `com.example.web` thì nó nằm ngoài `com.example.expenses`. Ứng dụng vẫn chạy, không báo gì, chỉ có `/hello` ra 404.

`@SpringBootApplication` còn bật phần tự cấu hình (auto-configuration). Spring Boot nhìn classpath, thấy có Tomcat và Spring MVC là phần web của Spring, nên dựng một server ở cổng 8080. Hai thứ đó vào project qua dòng này trong `pom.xml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc</artifactId>
</dependency>
```

Đây là một starter, thư viện chỉ để kéo theo một nhóm thư viện hợp nhau. Nó không cần `version`, vì khối `<parent>` ở trên đã chọn sẵn.

## Đi theo một request

```mermaid
flowchart LR
    A["Trình duyệt"] -->|"GET /hello"| B["Tomcat, cổng 8080"]
    B --> C["DispatcherServlet"]
    C -->|"tra bảng, gọi hàm"| D["HelloController"]
    D -->|"chuỗi trả về"| C
```

Tomcat đọc byte thành request. DispatcherServlet là một object của Spring đứng nhận mọi request, tra bảng rồi gọi đúng hàm. Rút gọn hết mức thì nó chỉ là một cái `Map`, với `() -> …` là lambda không nhận tham số nào:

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
4. Thêm hàm `about()` với `@GetMapping("/about")`, trả về một câu của bạn. Gọi ngay thì 404, chạy lại rồi thì 200: bảng đường dẫn chỉ lập lúc khởi động.
5. Thêm dòng `server.port=8081` vào `application.properties`, chạy lại, xem dòng `Tomcat started` đổi số. Xong thì xoá dòng đó.
6. Lưu mốc: `git init`, `git add .`, `git commit -m "Ứng dụng Spring Boot đầu tiên"`. Project đã có sẵn `.gitignore`.

Các bài sau xây tiếp trên project này.

## Tự kiểm tra

::::deep[Bạn không viết `new HelloController()` ở đâu cả. Ai tạo object đó, lúc nào?]
Spring tạo, một lần, lúc khởi động, nhờ thấy nhãn `@RestController`.
::::

::::deep[Bỏ `@RestController` nhưng giữ `@GetMapping` thì gọi `/hello` ra gì?]
404. Spring không tạo object của class này nên cũng không đọc nhãn trên các hàm của nó.
::::

::::deep[Vì sao chương trình không tự kết thúc sau khi `main` chạy hết?]
Tomcat vẫn đang chờ request. Java chỉ thoát khi không còn phần việc nào như vậy.
::::

## Khi phỏng vấn hỏi

:::interview[Spring và Spring Boot khác nhau thế nào?]{level=junior}
**Spring tạo và nối các object, kèm các thư viện web, dữ liệu. Spring Boot cấu hình sẵn những thứ đó và mang theo server.**

Nó nhìn classpath để đoán bạn cần gì: có Spring MVC và Tomcat thì dựng server web. Bạn tự khai cái nào thì phần tự cấu hình thường nhường cái đó.
:::
