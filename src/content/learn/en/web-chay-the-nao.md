---
title: How the web works
goal: Read a request and a response, and know what happens between the two.
minutes: 25
---

You have just eaten a bowl of pho in town and want to put its 45,000 đồng into your expense tracker from your phone. The tracker lives on the computer at home. The phone has to get the expense to that machine, and the machine has to understand what it is being asked to do.

The web solved this long ago, so start by looking at what a browser and a website say to each other.

## Reading one exchange

`curl` sends requests to websites from the command line. Windows and macOS come with it; on Ubuntu run `sudo apt install curl` if it is missing. On Windows type `curl.exe`, because in older PowerShell the word `curl` is a different command. `-v` makes it print the parts that are normally hidden:

```bash
curl -v http://example.com/
```

With a few lines left out, you get this. `>` marks what your machine sent, `<` marks what came back:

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

The side that asks is the client: `curl` here, usually a browser or a phone app. The side that answers is the server, a program that is already running and waiting. The question is a request, the answer is a response, and the agreement on how to write them is called HTTP. Both follow the same layout:

1. The first line. A request says what to do (`GET`) and with which path (`/`); a response says how it went (`200`).
2. The headers, extra information written one per line as `Name: value`.
3. An empty line, which says the headers are over.
4. The body, the actual content. A `GET` request usually has none.

The word at the start of a request is the method. `GET` asks to look, `POST` sends data, usually to create something new, `PUT` replaces and `DELETE` removes. The number in the response is the status code:

| Code | Meaning |
| --- | --- |
| 2xx | Done |
| 3xx | Usually: what you want is at another address |
| 4xx | The asking side got it wrong, such as 404: no such path |
| 5xx | The server broke along the way |

## Finding the right machine and the right program

Later on, your API will have an address (a URL) like this one: `http://localhost:8080/api/expenses?minAmount=20000`.

Read it from the left. `http` means speak HTTP, and `https` is HTTP with encryption. `localhost` is the machine to ask, here the very machine that is sending. `8080` is the port, a number that picks one program on that machine. `/api/expenses` is the path: what you want. The part after `?` is an extra condition, called the query.

`http://example.com/` has no port in it, so `http` falls back to 80 (and `https` to 443). The name `example.com` means nothing to the network, which finds machines by number. The client has to ask around first:

```mermaid
flowchart LR
    A["Client"] -->|"1. asks for a name"| B["DNS"]
    B -->|"2. IP address"| A
    A -->|"3. request"| C["Server, port 80"]
    C -->|"4. response"| A
```

DNS is the phone book of the Internet: it turns a name into an IP address such as `172.66.147.243`. With the number in hand, the client opens a connection to that machine, on the right port. A connection behaves like a pipe: the client writes its request into it, the server reads that and writes the response into the same pipe.

## Playing both roles

If HTTP is just text in a pipe, Java can send it by hand. A `Socket` is one end of a pipe, and a `ServerSocket` waits for others to connect:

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

This `try` opens three things, separated by `;`, and closes them all at the end. The 0 means "pick any free port for me". `accept()` takes the connection that just arrived, and `\r\n` is how HTTP ends a line. The server's `while` stops at the empty line, because the headers end there.

HTTP/2 and HTTP/3 pack these same parts into bytes to go faster. With HTTPS, somebody in the middle learns which machine you connect to but cannot read the content.

## Calling when nobody picks up

Now call a port where no program is waiting:

```bash
curl http://localhost:8080/
```

```text
curl: (7) Failed to connect to localhost port 8080 after 0 ms: Could not connect to server
```

There is no status code, because nobody received the request. A 404, on the other hand, was sent by a server that is alive.

Opening `localhost` on your phone fails in the same way, because there `localhost` is the phone itself.

## Your turn

1. Open `https://steelreed.com/roadmap/` in Chrome or Edge. Press `F12` (macOS: `Option + Command + I`), choose the **Network** tab, then reload the page.
2. Click the first row in the list. You have it right when you see the method `GET`, the code `200` and the header `content-type: text/html; charset=utf-8`.
3. Do the judged exercise: read the lines of a request and print its method, its path and one header.

## Check yourself

::::deep[Why do we need ports when there is already an IP address?]
The IP address leads to the machine. Several programs may be waiting on it, such as a web server and PostgreSQL. The port says which program the request is for.
::::

::::deep[What happens if the client forgets the empty line after the headers?]
The server thinks more headers are coming and keeps waiting. The client is waiting for an answer. They wait for each other until one side gives up and closes the connection.
::::

::::deep[`GET` means "just looking". Does anything stop a server from deleting data on a `GET`?]
Nothing does. It is a promise among people who build the web, and browsers rely on it. They may send a `GET` ahead of time to open a page faster, so never delete anything on a `GET`.
::::

## When an interviewer asks

:::interview[What happens when you type a web address and press Enter?]{level=junior}
**The browser asks DNS for the IP address, connects to the server, sends an HTTP request, receives the response and draws the page.**

With `https`, the two sides agree on encryption keys before the request is sent. A page usually needs images, CSS and JavaScript as well, so the browser goes on to send many more requests.
:::
