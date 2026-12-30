---
title: Web chạy thế nào
goal: Đọc được một request và một response, và biết chuyện gì xảy ra giữa hai cái đó.
minutes: 25
---

Bạn vừa ăn tô phở ngoài đường, muốn ghi 45.000 đồng vào Sổ chi tiêu bằng điện thoại, mà chương trình lại chạy trên máy tính ở nhà. Hai máy phải trao đổi được với nhau, giống như trình duyệt và trang web.

## Cấu trúc của HTTP request và response

**Client (bên hỏi) gửi request, server (bên trả lời) gửi response, và cả hai viết theo một mẫu do HTTP quy định.**

`curl` gửi request từ dòng lệnh. Windows và macOS có sẵn, Ubuntu thì `sudo apt install curl`. Windows gõ `curl.exe`, vì ở PowerShell cũ `curl` là lệnh khác. `-v` in cả những phần thường không hiện:

```bash
curl -v http://example.com/
```

Kết quả rút gọn, `>` là phần gửi đi, `<` là phần nhận về:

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

Client có thể là `curl`, trình duyệt hay app điện thoại. Server là chương trình đang chạy và chờ sẵn. Mẫu chung:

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

**URL ghi máy nào, chương trình nào và dữ liệu nào. DNS đổi tên miền thành địa chỉ IP để tìm ra máy đó.**

Đọc `http://localhost:8080/api/expenses?minAmount=20000` từ trái sang:

| Phần | Nghĩa |
| --- | --- |
| `http` | Trao đổi bằng HTTP. `https` là HTTP có mã hoá |
| `localhost` | Máy nhận request, ở đây là chính máy đang gửi |
| `8080` | Cổng (port), chỉ ra chương trình nào trên máy đó |
| `/api/expenses` | Đường dẫn, cho biết cần dữ liệu nào |
| `minAmount=20000` | Điều kiện thêm, gọi là query |

Không ghi cổng thì `http` dùng 80, `https` dùng 443. Còn `example.com` trong `http://example.com/` là tên miền. Mạng tìm máy theo địa chỉ IP, là một dãy số như `172.66.147.243`, nên client phải hỏi DNS trước:

```mermaid
flowchart LR
    A["Client"] -->|"1. hỏi tên miền"| B["DNS"]
    B -->|"2. địa chỉ IP"| A
    A -->|"3. request"| C["Server, cổng 80"]
    C -->|"4. response"| A
```

Có địa chỉ rồi, client mở kết nối tới đúng cổng. Request và response cùng đi qua kết nối này.

## Tự viết HTTP client và server bằng Socket trong Java

**Request và response chỉ là các dòng chữ, nên chương trình Java tự gửi và tự đọc được.**

Chương trình này đóng cả hai vai. `Socket` là một đầu của kết nối, `ServerSocket` chờ client kết nối tới:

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

- `try` mở ba object và tự đóng cả ba khi xong.
- `new ServerSocket(0)`: số 0 để hệ điều hành chọn một cổng trống.
- `accept()` nhận kết nối vừa tới. `\r\n` là cặp ký tự xuống dòng mà HTTP quy định. Server dừng đọc ở dòng trống, vì header hết ở đó.

HTTP/2 và HTTP/3 gửi đúng những phần này ở dạng nhị phân để nhanh hơn. Khi dùng HTTPS, người theo dõi đường mạng biết bạn kết nối tới máy nào nhưng không đọc được nội dung.

## Lỗi Failed to connect khi cổng không có server

**`Failed to connect` nghĩa là không có server nào nhận request, nên cũng không có mã trạng thái.**

Thử gửi request tới một cổng không có chương trình nào đang chờ:

```bash
curl http://localhost:8080/
```

```text
curl: (7) Failed to connect to localhost port 8080 after 0 ms: Could not connect to server
```

Mã 404 thì khác, đó là câu trả lời của một server đang chạy.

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
