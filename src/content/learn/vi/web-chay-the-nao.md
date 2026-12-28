---
title: Web chạy thế nào
goal: Đọc được một request và một response, và biết chuyện gì xảy ra giữa hai cái đó.
minutes: 25
---

Bạn vừa ăn tô phở ngoài đường, muốn ghi 45.000 đồng vào Sổ chi tiêu bằng điện thoại. Chương trình Sổ chi tiêu lại chạy trên máy tính ở nhà. Điện thoại phải gửi được khoản chi tới máy đó, và máy đó phải hiểu điện thoại yêu cầu việc gì. Trình duyệt và trang web cũng trao đổi theo cách này, nên ta xem chúng gửi gì cho nhau trước.

## Cấu trúc của HTTP request và response

`curl` là chương trình gửi yêu cầu tới trang web từ dòng lệnh. Windows và macOS có sẵn, Ubuntu thì `sudo apt install curl`. Windows gõ `curl.exe`, vì ở PowerShell cũ `curl` là lệnh khác. `-v` in cả những phần thường không hiện:

```bash
curl -v http://example.com/
```

Kết quả đã rút gọn, dấu `>` là phần gửi đi, dấu `<` là phần nhận về:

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

Bên gửi yêu cầu gọi là client, như `curl`, trình duyệt hay app điện thoại. Bên trả lời là server, một chương trình đang chạy và chờ sẵn. Yêu cầu gọi là request, câu trả lời gọi là response, và HTTP là bộ quy tắc về cách viết chúng. Cả hai cùng một mẫu:

1. Dòng đầu. Request ghi việc cần làm (`GET`) và đường dẫn (`/`), response ghi kết quả (`200`).
2. Các header, là thông tin kèm theo, mỗi dòng một `Tên: giá trị`.
3. Một dòng trống, báo là hết header.
4. Body, là nội dung chính. Request `GET` thường không có phần này.

Chữ đứng đầu request gọi là method. `GET` là xem, `POST` là gửi dữ liệu, thường để tạo mới, `PUT` là thay, `DELETE` là xoá. Con số trong response là mã trạng thái (status code):

| Mã | Nghĩa |
| --- | --- |
| 2xx | Đã làm xong |
| 3xx | Thường là thứ bạn cần nằm ở địa chỉ khác |
| 4xx | Request sai, ví dụ 404: không có đường dẫn này |
| 5xx | Server gặp lỗi khi xử lý request |

## URL, cổng và DNS giúp client tìm đúng server

Sau này API của bạn sẽ có địa chỉ (URL) kiểu này: `http://localhost:8080/api/expenses?minAmount=20000`.

Đọc từ trái sang. `http` cho biết hai bên trao đổi bằng HTTP, còn `https` là HTTP có mã hoá. `localhost` là máy nhận request, ở đây là chính máy đang gửi. `8080` là cổng (port), con số chỉ ra chương trình nào trên máy đó. `/api/expenses` là đường dẫn, cho biết cần dữ liệu nào. Phần sau dấu `?` là điều kiện thêm, gọi là query.

Địa chỉ `http://example.com/` không ghi cổng, khi đó `http` dùng cổng 80 và `https` dùng 443. Còn `example.com` là tên miền. Mạng tìm máy theo địa chỉ IP, là một dãy số, nên client phải hỏi địa chỉ đó trước:

```mermaid
flowchart LR
    A["Client"] -->|"1. hỏi tên miền"| B["DNS"]
    B -->|"2. địa chỉ IP"| A
    A -->|"3. request"| C["Server, cổng 80"]
    C -->|"4. response"| A
```

DNS là hệ thống đổi tên miền thành địa chỉ IP như `172.66.147.243`. Có địa chỉ rồi, client mở kết nối tới đúng cổng trên máy đó. Client gửi request qua kết nối, server gửi response về cũng qua đó.

## Tự viết HTTP client và server bằng Socket trong Java

Request và response ở trên chỉ là các dòng chữ, nên ta tự gửi bằng Java được. Chương trình này vừa là client vừa là server. `Socket` là một đầu của kết nối, còn `ServerSocket` chờ client kết nối tới:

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

`try` mở ba object, cách nhau bằng `;`, và tự đóng cả ba khi xong. Số 0 nghĩa là để hệ điều hành chọn một cổng trống. `accept()` nhận kết nối vừa tới, còn `\r\n` là cặp ký tự xuống dòng mà HTTP quy định. Server dừng đọc ở dòng trống, vì header hết ở đó.

HTTP/2 và HTTP/3 gửi đúng những phần này ở dạng nhị phân thay cho dòng chữ để nhanh hơn. Khi dùng HTTPS, người theo dõi đường mạng biết bạn kết nối tới máy nào nhưng không đọc được nội dung.

## Lỗi Failed to connect khi cổng không có server

Thử gửi request tới một cổng không có chương trình nào đang chờ:

```bash
curl http://localhost:8080/
```

```text
curl: (7) Failed to connect to localhost port 8080 after 0 ms: Could not connect to server
```

Không có mã trạng thái, vì không có server nào nhận request. Mã 404 thì khác, đó là câu trả lời của một server đang chạy.

Mở `localhost` trên điện thoại cũng không tới được máy tính của bạn, vì khi đó `localhost` là chính chiếc điện thoại.

## Tự làm

1. Mở `https://steelreed.com/roadmap/` trong Chrome hoặc Edge. Bấm `F12` (macOS: `Option + Command + I`), chọn thẻ **Network**, rồi tải lại trang.
2. Bấm dòng đầu tiên trong danh sách. Bạn làm đúng khi thấy method `GET`, mã `200`, và header `content-type: text/html; charset=utf-8`.
3. Làm bài có máy chấm: đọc các dòng của một request, in ra method, đường dẫn và một header.

## Tự kiểm tra

::::deep[Vì sao cần cổng, có địa chỉ IP rồi mà?]
IP chỉ cho biết máy nào. Trên máy đó có nhiều chương trình cùng chờ, cổng cho biết request dành cho chương trình nào.
::::

::::deep[Chuyện gì xảy ra nếu client quên gửi dòng trống sau header?]
Server tưởng header chưa hết nên chờ tiếp, còn client chờ trả lời. Hai bên chờ nhau tới khi một bên hết thời gian chờ.
::::

::::deep[`GET` là "chỉ xem". Có gì ngăn server xoá dữ liệu khi nhận `GET` không?]
Không. Đây chỉ là quy ước của HTTP. Trình duyệt dựa vào nó và có thể tự gửi `GET` trước để mở trang nhanh hơn, nên đừng xoá dữ liệu khi nhận `GET`.
::::

## Khi phỏng vấn hỏi

:::interview[Chuyện gì xảy ra khi bạn gõ một địa chỉ web rồi nhấn Enter?]{level=junior}
**Trình duyệt hỏi DNS để lấy địa chỉ IP, mở kết nối tới server, gửi request HTTP, nhận response rồi hiển thị trang.**

Với `https`, hai bên thống nhất khoá mã hoá rồi mới gửi request. Trang còn cần ảnh, CSS, JavaScript, nên trình duyệt gửi tiếp nhiều request nữa.
:::
