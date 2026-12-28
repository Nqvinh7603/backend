---
title: Ứng dụng Spring Boot đầu tiên
goal: Chạy một server web trên máy, gọi nó từ trình duyệt, và biết ai gọi hàm của bạn.
minutes: 30
---

Ở bài Web chạy thế nào, bạn gửi và đọc HTTP bằng tay. Server thật còn phải nhận nhiều người cùng lúc, đọc đủ kiểu header, đổi JSON, trả lỗi cho đúng. Phần đó giống nhau ở mọi ứng dụng, nên đã có người viết sẵn.

## Nói dễ hiểu

**Spring** là bộ thư viện tạo các object của ứng dụng, nối chúng với nhau, và gọi hàm của bạn khi có request tới. **Spring Boot** là lớp đặt lên trên: nó chọn sẵn thư viện hợp nhau, cấu hình sẵn, và mang theo luôn một server web.

Trước giờ code của bạn gọi thư viện. Giờ thì ngược lại: Spring gọi code của bạn. Vì vậy bạn cần biết nó tìm ra hàm của bạn bằng cách nào.

## Viết thử

**Bước 1: tạo project.** Mở [start.spring.io](https://start.spring.io), chọn như bảng, mục khác giữ nguyên:

| Mục | Chọn |
| --- | --- |
| Project | **Maven** |
| Spring Boot | 4.2.1, hoặc bản 4.2 mới hơn không có chữ SNAPSHOT |
| Group | `com.example` |
| Artifact | `expenses` |
| Java | **25** (trang chọn sẵn 17, nhớ đổi) |
| Dependencies | **Spring Web** |

Bấm **Generate**, giải nén, mở thư mục `expenses` bằng IntelliJ, chờ Maven tải xong. Trong đó có:

| File | Để làm gì |
| --- | --- |
| `pom.xml` | Khai thư viện |
| `ExpensesApplication.java` | Chỗ bắt đầu: hàm `main` |
| `application.properties` | Cài đặt của ứng dụng |
| `mvnw`, `mvnw.cmd` | Chạy Maven mà không cần cài: lần đầu nó tự tải Maven về |

**Bước 2: viết một controller.** Tạo class `HelloController` cùng package với `ExpensesApplication`:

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

**Bước 3: chạy.** Bấm tam giác xanh trong `ExpensesApplication`, hoặc gõ `./mvnw spring-boot:run` ở thư mục project (Windows: `.\mvnw.cmd spring-boot:run`). Tìm hai dòng log dưới đây. **Tomcat** là server web đi kèm:

```text
Tomcat started on port 8080 (http) with context path '/'
Started ExpensesApplication in 0.65 seconds (process running for 0.813)
```

Chương trình không thoát vì đang chờ request. Mở `http://localhost:8080/hello` trong trình duyệt:

```text
Hello from the expense tracker
```

Muốn dừng, bấm ô vuông đỏ hay `Ctrl + C` trong Terminal.

## Bên trong máy

Chữ bắt đầu bằng `@` là **annotation**: một nhãn dán lên code. Nhãn không tự làm gì, phải có ai đó đọc nó, như trình biên dịch đọc `@Override`. Ở đây người đọc là Spring, lúc khởi động:

| Nhãn | Spring thấy thì làm gì |
| --- | --- |
| `@SpringBootApplication` | Tìm các class có nhãn, bắt đầu từ package của class này trở vào trong. Bật phần tự cấu hình |
| `@RestController` | Tạo một object của class này. Kết quả các hàm của nó được ghi vào body của response |
| `@GetMapping("/hello")` | Ghi vào bảng: `GET /hello` thì gọi hàm này |

**Tự cấu hình** (auto-configuration) nghĩa là Spring Boot nhìn classpath. Thấy có Tomcat và Spring MVC (phần web của Spring), nó tạo server với cài đặt mặc định, cổng 8080.

Tomcat từ đâu ra? Trong `pom.xml` có một **starter**, thư viện chỉ để kéo theo một nhóm thư viện hợp nhau:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc</artifactId>
</dependency>
```

Không cần `version`, vì khối `<parent>` ở trên đã chọn sẵn.

Còn khi có request:

```mermaid
flowchart LR
    A["Trình duyệt"] -->|"GET /hello"| B["Tomcat, cổng 8080"]
    B --> C["DispatcherServlet"]
    C -->|"tra bảng, gọi hàm"| D["HelloController"]
    D -->|"chuỗi trả về"| C
```

Tomcat đọc byte thành request. **DispatcherServlet** là một object của Spring nhận mọi request, tra bảng, rồi gọi đúng hàm. Rút lại còn một `Map`:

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

`() -> …` là lambda không nhận tham số nào.

## Chỗ hay sai

**Chạy hai lần cùng lúc.** Bản cũ còn giữ cổng nên bản mới không mở được:

```text
Web server failed to start. Port 8080 was already in use.
```

Tìm bản đang chạy rồi dừng nó.

**Đặt controller ngoài package gốc.** Class ở `com.example.web` nằm ngoài `com.example.expenses`, nên Spring không tìm tới. Ứng dụng vẫn chạy, không báo gì, và `/hello` ra 404.

## Tự làm

1. Làm ba bước ở trên tới khi thấy câu chào.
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
