---
title: How the web works
goal: Read a request and a response, and know what happens between the two.
minutes: 25
---

You have just eaten a bowl of pho in town and want to put its 45,000 đồng into your expense tracker from your phone, but the program runs on your computer at home. The two machines have to communicate, the way a browser and a website do.

## The structure of an HTTP request and response

**The client (the side that asks) sends a request, the server (the side that answers) sends a response, and HTTP sets one layout for both.**

`curl` sends requests from the command line. Windows and macOS come with it; on Ubuntu run `sudo apt install curl`. On Windows type `curl.exe`, because in older PowerShell `curl` is a different command. `-v` prints the parts that are normally hidden:

```bash
curl -v http://example.com/
```

The shortened result, where `>` marks what was sent and `<` what came back:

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

The client may be `curl`, a browser or a phone app. The server is a program already running and waiting. The shared layout:

1. The first line. A request says what to do (`GET`) and with which path (`/`); a response says how it went (`200`).
2. The headers, extra information written one per line as `Name: value`.
3. An empty line, which says the headers are over.
4. The body, the actual content. A `GET` request usually has none.

The word at the start of a request is the method. `GET` asks to look, `POST` sends data, usually to create something new, `PUT` replaces and `DELETE` removes. The number in the response is the status code:

| Code | Meaning |
| --- | --- |
| 2xx | Done |
| 3xx | Usually: what you want is at another address |
| 4xx | The request is wrong, such as 404: no such path |
| 5xx | The server hit an error while handling the request |

## How the URL, port and DNS lead a client to the right server

**A URL says which machine, which program and which data. DNS turns a domain name into the IP address of that machine.**

Read `http://localhost:8080/api/expenses?minAmount=20000` from the left:

| Part | Meaning |
| --- | --- |
| `http` | Communicate over HTTP. `https` is HTTP with encryption |
| `localhost` | The machine that receives the request, here the same one that sends it |
| `8080` | The port, which says which program on that machine |
| `/api/expenses` | The path, which says what data you want |
| `minAmount=20000` | An extra condition, called the query |

With no port in the URL, `http` uses 80 and `https` uses 443. The `example.com` in `http://example.com/` is a domain name. The network finds machines by IP address, a number such as `172.66.147.243`, so the client has to ask DNS first:

```mermaid
flowchart LR
    A["Client"] -->|"1. asks for a name"| B["DNS"]
    B -->|"2. IP address"| A
    A -->|"3. request"| C["Server, port 80"]
    C -->|"4. response"| A
```

With the address, the client opens a connection to the right port. The request and the response both travel over it.

## Write an HTTP client and server with Socket in Java

**Requests and responses are just lines of text, so a Java program can send and read them itself.**

This program is both the client and the server. A `Socket` is one end of a connection, and a `ServerSocket` waits for clients to connect:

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
                IO.println("Server reads: " + line);
                line = request.readLine();
            }
            send(connection, "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nHi");

            IO.println("Client reads: " + reader(client).readLine());
        }
    }
}
```

```output
Server reads: GET /hello HTTP/1.1
Server reads: Host: localhost
Client reads: HTTP/1.1 200 OK
```

- `try` opens three objects and closes all of them at the end.
- `new ServerSocket(0)`: the 0 asks the operating system to pick a free port.
- `accept()` takes the connection that just arrived. `\r\n` is the pair of characters that HTTP requires at the end of a line. The server stops reading at the empty line, because the headers end there.

HTTP/2 and HTTP/3 send these same parts in a binary format, which is faster. With HTTPS, somebody watching the network learns which machine you connect to but cannot read the content.

## The Failed to connect error when no server uses the port

**`Failed to connect` means no server received the request, so there is no status code either.**

Send a request to a port where no program is waiting:

```bash
curl http://localhost:8080/
```

```text
curl: (7) Failed to connect to localhost port 8080 after 0 ms: Could not connect to server
```

A 404 is different: it is an answer from a server that is running.

Opening `localhost` on your phone does not reach your computer either, because there `localhost` is the phone itself.

## Your turn

1. Open `https://steelreed.com/roadmap/` in Chrome or Edge. Press `F12` (macOS: `Option + Command + I`), choose the **Network** tab, then reload the page.
2. Click the first row in the list. You have it right when you see the method `GET`, the code `200` and the header `content-type: text/html; charset=utf-8`.
3. Do the judged exercise: read the lines of a request and print its method, its path and one header.

## Check yourself

::::deep[Why do we need ports when there is already an IP address?]
The IP address leads to the machine. Several programs may be waiting on it, such as a web server and PostgreSQL. The port says which program the request is for.
::::

::::deep[What happens if the client forgets the empty line after the headers?]
The server thinks more headers are coming and keeps waiting. The client is waiting for an answer. They wait for each other until one side times out and closes the connection.
::::

::::deep[`GET` means "just looking". Does anything stop a server from deleting data on a `GET`?]
Nothing does. This is a convention of HTTP, and a server can still break it. Browsers rely on the convention and may send a `GET` ahead of time to open a page faster, so never delete anything on a `GET`.
::::

## When an interviewer asks

:::interview[What happens when you type a web address and press Enter?]{level=junior}
**The browser asks DNS for the IP address, connects to the server, sends an HTTP request, receives the response and displays the page.**

With `https`, the two sides agree on encryption keys before the request is sent. A page usually needs images, CSS and JavaScript as well, so the browser goes on to send many more requests.
:::
