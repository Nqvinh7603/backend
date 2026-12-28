---
title: Web chạy thế nào
goal: Đọc được một request và một response, và biết chuyện gì xảy ra giữa hai cái đó.
minutes: 25
---

Bạn vừa ăn tô phở ngoài đường, muốn ghi 45.000 đồng vào Sổ chi tiêu bằng điện thoại. Sổ thì nằm trong máy tính ở nhà. Điện thoại phải gửi được khoản chi tới máy đó, và máy đó phải hiểu nó đang nhờ việc gì. Trình duyệt và trang web làm việc này mỗi ngày, nên xem chúng nói gì với nhau trước.

## Đọc một cuộc hỏi đáp

`curl` là chương trình gửi yêu cầu tới trang web từ dòng lệnh. Windows và macOS có sẵn, Ubuntu thì `sudo apt install curl`. Windows gõ `curl.exe`, vì ở PowerShell cũ `curl` là lệnh khác. `-v` in cả phần thường bị giấu:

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

Bên hỏi gọi là client, như `curl`, trình duyệt hay app điện thoại. Bên trả lời là server, một chương trình chạy sẵn. Lời hỏi gọi là request, lời đáp là response, và bản quy ước cách viết chúng tên là HTTP. Cả hai cùng một mẫu:

1. Dòng đầu. Request ghi việc cần làm (`GET`) và đường dẫn (`/`), response ghi kết quả (`200`).
2. Các header, là thông tin kèm theo, mỗi dòng một `Tên: giá trị`.
3. Một dòng trống, báo là hết header.
4. Body, là nội dung chính. Request `GET` thường không có phần này.

Chữ đứng đầu request gọi là method. `GET` là xem, `POST` là gửi dữ liệu, thường để tạo mới, `PUT` là thay, `DELETE` là xoá. Con số trong response là mã trạng thái (status code):

| Mã | Nghĩa |
| --- | --- |
| 2xx | Đã làm xong |
| 3xx | Thường là thứ bạn cần nằm ở địa chỉ khác |
| 4xx | Bên hỏi sai, ví dụ 404: không có đường dẫn này |
| 5xx | Server hỏng giữa chừng |

## Tìm ra đúng máy, đúng chương trình

Sau này API của bạn sẽ có địa chỉ (URL) kiểu này: `http://localhost:8080/api/expenses?minAmount=20000`.

Đọc từ trái sang. `http` là nói chuyện bằng HTTP, còn `https` là HTTP có mã hoá. `localhost` là máy cần hỏi, ở đây là chính máy đang gửi. `8080` là cổng (port), con số chỉ ra chương trình nào trên máy đó. `/api/expenses` là đường dẫn, nói cần thứ gì. Sau dấu `?` là điều kiện thêm, gọi là query.

Địa chỉ `http://example.com/` không ghi cổng, khi đó `http` dùng cổng 80 và `https` dùng 443. Còn tên `example.com` thì mạng không hiểu, vì mạng tìm máy theo số. Client phải hỏi trước:

```mermaid
flowchart LR
    A["Client"] -->|"1. hỏi tên miền"| B["DNS"]
    B -->|"2. địa chỉ IP"| A
    A -->|"3. request"| C["Server, cổng 80"]
    C -->|"4. response"| A
```

DNS là cuốn danh bạ của Internet, nó đổi tên miền thành địa chỉ IP như `172.66.147.243`. Có số rồi, client mở kết nối tới máy đó. Kết nối giống một đường ống: client ghi request vào, server đọc rồi ghi response vào chính ống đó.

## Tự đóng cả hai vai

Nếu HTTP chỉ là chữ chạy trong ống thì Java gửi bằng tay cũng được. `Socket` là một đầu ống, `ServerSocket` là thứ ngồi chờ người khác nối vào:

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

`try` mở ba thứ, cách nhau bằng `;`, và tự đóng hết khi xong. Số 0 nghĩa là "chọn giúp một cổng trống". `accept()` nhận kết nối vừa tới, còn `\r\n` là cách HTTP xuống dòng. Server dừng đọc ở dòng trống, vì header hết ở đó.

HTTP/2 và HTTP/3 gói đúng những phần này thành byte cho nhanh hơn. Dùng HTTPS thì người đứng giữa đường biết bạn nối tới máy nào nhưng không đọc được nội dung.

## Gọi mà không ai nghe

Gọi vào một cổng không có chương trình nào chờ:

```bash
curl http://localhost:8080/
```

```text
curl: (7) Failed to connect to localhost port 8080 after 0 ms: Could not connect to server
```

Không có mã trạng thái, vì chẳng ai nhận request. Còn 404 là câu trả lời của một server đang sống.

Mở `localhost` trên điện thoại cũng gặp lỗi này, vì lúc đó `localhost` là chính chiếc điện thoại.

## Tự làm

1. Mở `https://steelreed.com/roadmap/` trong Chrome hoặc Edge. Bấm `F12` (macOS: `Option + Command + I`), chọn thẻ **Network**, rồi tải lại trang.
2. Bấm dòng đầu tiên trong danh sách. Bạn làm đúng khi thấy method `GET`, mã `200`, và header `content-type: text/html; charset=utf-8`.
3. Làm bài có máy chấm: đọc các dòng của một request, in ra method, đường dẫn và một header.

## Tự kiểm tra

::::deep[Vì sao cần cổng, có địa chỉ IP rồi mà?]
IP chỉ tới chiếc máy. Trên đó có nhiều chương trình cùng chờ, cổng chọn ra một.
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

Với `https`, hai bên thống nhất khoá mã hoá rồi mới gửi request. Trang còn cần ảnh, CSS, JavaScript, nên trình duyệt gửi tiếp nhiều request nữa.
:::
