---
title: Web chạy thế nào
goal: Đọc được một request và một response, và biết chuyện gì xảy ra giữa hai cái đó.
minutes: 25
---

Sổ chi tiêu của bạn chỉ chạy trên một chiếc máy. Bạn đang ngoài đường, muốn ghi tô phở vừa ăn bằng điện thoại. Điện thoại phải gửi được khoản chi tới máy kia, và máy kia phải hiểu nó muốn gì.

## Nói dễ hiểu

**HTTP** là quy ước để hai chương trình hỏi và đáp nhau qua mạng. Bên hỏi là **client**, như trình duyệt hay app. Bên đáp là **server**, một chương trình chạy sẵn và chờ. Lời hỏi gọi là **request**, lời đáp gọi là **response**.

Địa chỉ của một request là **URL**. Tách `http://localhost:8080/api/expenses?minAmount=20000` ra:

| Phần | Nghĩa |
| --- | --- |
| `http` | Nói chuyện bằng HTTP. `https` là HTTP có mã hoá |
| `localhost` | Hỏi máy nào. `localhost` nghĩa là chính máy đang gửi |
| `8080` | **Cổng** (port): số chỉ ra chương trình nào trên máy đó. Không ghi thì `http` là 80, `https` là 443 |
| `/api/expenses` | Đường dẫn (path): cần thứ gì |
| `?minAmount=20000` | Điều kiện thêm (query) |

## Viết thử

`curl` là chương trình gửi request từ dòng lệnh, có sẵn trên Windows và macOS (Ubuntu: `sudo apt install curl`). Trên Windows gõ `curl.exe`, vì ở PowerShell cũ chữ `curl` là lệnh khác. `-v` in cả phần thường bị giấu:

```bash
curl -v http://example.com/
```

Rút gọn, dấu `>` là phần gửi đi, dấu `<` là phần nhận về:

```text
> GET / HTTP/1.1
> Host: example.com
> Accept: */*
>
< HTTP/1.1 200 OK
< Content-Type: text/html; charset=utf-8
<
<!doctype html><html lang=en>...
```

Cả hai theo cùng một mẫu:

1. **Dòng đầu.** Request ghi việc (`GET`) và đường dẫn (`/`). Response ghi kết quả (`200`).
2. **Header**: thông tin kèm theo, mỗi dòng một `Tên: giá trị`.
3. **Một dòng trống**, báo là hết header.
4. **Body**: nội dung chính. Request `GET` thường không có body.

Chữ đứng đầu request là **method**: `GET` để xem, `POST` để gửi dữ liệu, thường là tạo thứ mới, `PUT` để thay, `DELETE` để xoá.

Con số ở response là **mã trạng thái** (status code):

| Mã | Nghĩa |
| --- | --- |
| 2xx | Đã làm xong |
| 3xx | Thường là thứ bạn cần nằm ở địa chỉ khác |
| 4xx | Bên hỏi sai, ví dụ 404: không có đường dẫn này |
| 5xx | Server hỏng giữa chừng |

## Bên trong máy

```mermaid
flowchart LR
    A["Client"] -->|"1. hỏi tên miền"| B["DNS"]
    B -->|"2. địa chỉ IP"| A
    A -->|"3. request"| C["Server, cổng 80"]
    C -->|"4. response"| A
```

1. Mạng tìm máy theo số. Client hỏi **DNS**, cuốn danh bạ của Internet, để đổi `example.com` thành một **địa chỉ IP** như `172.66.147.243`.
2. Client mở kết nối tới địa chỉ và cổng đó. Kết nối giống đường ống: byte vào trước ra trước.
3. Client ghi request vào ống. Server đọc rồi ghi response vào chính ống đó.

Chương trình dưới đây đóng cả hai vai và gửi HTTP bằng tay. `Socket` là một đầu ống, còn `ServerSocket` là thứ chờ người khác nối vào:

```java run
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.ServerSocket;
import java.net.Socket;

public class Main {
    static BufferedReader reader(Socket socket) throws IOException {
        return new BufferedReader(new InputStreamReader(socket.getInputStream()));
    }

    static void send(Socket socket, String text) throws IOException {
        socket.getOutputStream().write(text.getBytes());
    }

    public static void main(String[] args) throws IOException {
        try (ServerSocket server = new ServerSocket(0);
             Socket client = new Socket("localhost", server.getLocalPort());
             Socket connection = server.accept()) {
            send(client, "GET /hello HTTP/1.1\r\nHost: localhost\r\n\r\n");

            BufferedReader request = reader(connection);
            String line = request.readLine();
            while (!line.equals("")) {
                IO.println("Server đọc: " + line);
                line = request.readLine();
            }
            send(connection, "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nHi");

            IO.println("Client đọc: " + reader(client).readLine());
        }
    }
}
```

```output
Server đọc: GET /hello HTTP/1.1
Server đọc: Host: localhost
Client đọc: HTTP/1.1 200 OK
```

`try` mở ba thứ, cách nhau bằng `;`, và tự đóng hết khi xong. Số 0 nghĩa là "chọn giúp một cổng trống". `accept()` nhận kết nối vừa tới. `\r\n` là cách HTTP xuống dòng. Server dừng ở dòng trống, vì header hết ở đó.

HTTP/1.1 là chữ như bạn thấy. HTTP/2 và HTTP/3 gói đúng những phần này thành byte cho nhanh hơn. HTTPS thì mã hoá request và response: người đứng giữa biết bạn nối tới máy nào, nhưng không đọc được nội dung.

## Chỗ hay sai

**Lẫn "không nối được" với 404.** Gọi vào cổng không có chương trình nào chờ:

```bash
curl http://localhost:8080/
```

```text
curl: (7) Failed to connect to localhost port 8080 after 0 ms: Could not connect to server
```

Không ai nhận request nên không có mã trạng thái. Còn 404 là do một server đang sống trả lời.

**Mở `localhost` trên điện thoại.** Lúc đó nó là chính chiếc điện thoại, không phải máy tính.

## Tự làm

1. Mở `https://steelreed.com/roadmap/` trong Chrome hoặc Edge. Bấm `F12` (macOS: `Option + Command + I`), chọn thẻ **Network**, rồi tải lại trang.
2. Bấm dòng đầu tiên trong danh sách. Bạn làm đúng khi thấy method `GET`, mã `200`, và header `content-type: text/html; charset=utf-8`.
3. Làm bài có máy chấm: đọc các dòng của một request, in ra method, đường dẫn và một header.

## Tự kiểm tra

::::deep[Vì sao cần cổng, có địa chỉ IP rồi mà?]
IP chỉ tới chiếc máy. Trên đó có nhiều chương trình cùng chờ, như server web và PostgreSQL. Cổng chọn ra một.
::::

::::deep[Chuyện gì xảy ra nếu client quên gửi dòng trống sau header?]
Server tưởng header chưa hết nên chờ tiếp, còn client chờ trả lời. Hai bên chờ nhau tới khi một bên bỏ cuộc.
::::

::::deep[`GET` là "chỉ xem". Có gì ngăn server xoá dữ liệu khi nhận `GET` không?]
Không. Đó là lời hứa giữa những người viết web, và trình duyệt tin vào nó. Nó có thể tự gửi `GET` trước để mở trang nhanh hơn, nên đừng xoá gì khi nhận `GET`.
::::

## Khi phỏng vấn hỏi

:::interview[Chuyện gì xảy ra khi bạn gõ một địa chỉ web rồi nhấn Enter?]{level=junior}
**Trình duyệt hỏi DNS để lấy địa chỉ IP, mở kết nối tới server, gửi request HTTP, nhận response rồi vẽ trang.**

Với `https`, hai bên thống nhất khoá mã hoá rồi mới gửi request. Trang thường cần thêm ảnh, CSS, JavaScript, nên trình duyệt gửi tiếp nhiều request nữa.
:::
