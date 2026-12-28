---
status: hidden
title: "Reverse proxy khác forward proxy thế nào? Backend sau proxy lấy đúng IP client và scheme ra sao?"
level: junior
access: pro
order: 410
subtopic: proxy
tags: [nginx, reverse-proxy, networking]
posts: [reverse-proxy-nginx-routing]
related: [nginx-in-front-of-spring-boot]
quiz:
  question: "Backend sau nhiều lớp proxy cần IP client thật từ header `X-Forwarded-For`. Đọc thế nào là đúng?"
  options:
    - "Lấy phần tử đầu tiên bên trái, vì đó luôn là IP client"
    - "Đọc từ phải sang, bỏ IP các proxy tin cậy, lấy cái kế tiếp"
    - "Lấy địa chỉ của kết nối TCP, vì header không đáng tin"
    - "Lấy phần tử cuối cùng bên phải, vì nó được ghi mới nhất"
  answer: 1
  why: "Mỗi proxy nối IP vào cuối, nên phần bên phải do proxy của bạn ghi, còn phần tử đầu do client gửi và giả mạo được. Địa chỉ kết nối TCP chỉ là IP của proxy gần nhất."
  wrong:
    - "Phần bên trái do client gửi lên, nên ai cũng tự điền được một IP giả vào đó."
    - "Sau proxy, địa chỉ kết nối TCP chỉ là IP của proxy gần backend nhất, không phải của client."
    - "Phần tử cuối là địa chỉ mà proxy gần backend nhất nhìn thấy; có nhiều lớp thì đó là một proxy khác."
---

## Trả lời ngắn

Forward proxy đứng phía client, đi ra Internet thay client. Reverse proxy đứng phía server, nhận request thay backend. Backend chỉ thấy proxy, nên proxy phải gửi kèm `X-Forwarded-*`.

```mermaid
flowchart TD
  C["Client"] --> F["Forward proxy<br/>proxy công ty, VPN"]
  F --> I["Internet"]
  I --> R["Reverse proxy<br/>Nginx, Envoy"]
  R -->|"X-Forwarded-For, Proto"| B1["Backend 1"]
  R --> B2["Backend 2"]
```

**3 ý phải nói:**

1. Forward thay client, reverse thay server.
2. Thiếu `X-Forwarded-*` thì sai IP, sai HTTPS.
3. Đọc `X-Forwarded-For` từ phải sang.

## 1. Vị trí của forward proxy và reverse proxy

Nhân viên mở một trang web từ mạng công ty. Trình duyệt gửi request tới Squid của công ty, Squid ra Internet lấy trang về, nên trang web kia chỉ thấy IP của Squid. Đó là forward proxy, công ty dùng nó để lọc web và kiểm soát đường ra.

Tới nơi, request gặp Nginx của trang web trước. Nginx giải mã TLS, chọn một backend rồi chuyển vào; người dùng không biết phía sau có mấy máy. Đó là reverse proxy, HAProxy và Envoy cũng làm việc này.

## 2. Gửi IP và scheme gốc qua header `X-Forwarded-*`

Backend nhận kết nối từ Nginx nên coi Nginx là client, và chặng này thường là HTTP. Log, giới hạn tần suất và link redirect đều sai theo. Nginx phải nói lại thông tin gốc:

```nginx
proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

Bên Spring Boot đặt `server.forward-headers-strategy=native` để Tomcat đọc các header này.

## 3. Đọc `X-Forwarded-For` từ phải sang

```text
X-Forwarded-For: 1.2.3.4, 203.0.113.7, 10.0.0.5   // mỗi lớp nối thêm IP nó thấy
```

`10.0.0.5` là load balancer của mình, bỏ qua. `203.0.113.7` là IP đầu tiên không thuộc proxy tin cậy, đó là client. Còn `1.2.3.4` do client tự gửi lên, điền gì cũng được.

## Câu hỏi nối tiếp

- **Reverse proxy hay API gateway?** Cần xác thực JWT, quota theo client, đổi request theo API thì dùng gateway.
- **Rate limit bỗng chặn nhầm mọi người?** Nginx đang đếm theo IP của load balancer phía trước. Khai `set_real_ip_from <dải IP LB>` và `real_ip_header X-Forwarded-For`.
- **Bẫy:** Lấy phần tử đầu của `X-Forwarded-For` làm IP client thì ai cũng né được giới hạn tần suất, chỉ cần mỗi lần gửi một IP giả khác.
