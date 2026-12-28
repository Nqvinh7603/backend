---
title: "HTTP/2 cải thiện gì so với HTTP/1.1, và HTTP/3 giải quyết thêm vấn đề gì?"
level: mid
access: pro
order: 150
subtopic: http-network
tier: extended
tags: [http2, http3, performance, protocol]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [rest-vs-grpc-vs-graphql, l4-vs-l7-load-balancer, what-happens-when-calling-https-url]
quiz:
  question: "HTTP/2 multiplex nhiều stream trên một TCP connection. Khi mạng mất một gói TCP, chuyện gì xảy ra?"
  options:
    - "Mọi stream cùng chờ gói đó (HOL ở tầng TCP); HTTP/3 trên QUIC tránh được"
    - "Chỉ stream chứa gói bị mất phải chờ, các stream khác chạy tiếp"
    - "Browser tự mở thêm 6 connection để bù cho stream bị chậm"
    - "Gói mất bị bỏ qua, vì HTTP/2 chạy trên UDP"
  answer: 0
  why: "TCP giao dữ liệu theo đúng thứ tự, nên một gói mất chặn mọi stream phía sau dù không liên quan. QUIC xử lý mất gói theo từng stream, nên HTTP/3 bỏ được HOL ở tầng này."
  wrong:
    - "Đó là hành vi của QUIC. TCP không biết stream nào với stream nào, nó giữ mọi byte phía sau gói bị mất."
    - "Mở 6 connection mỗi host là thói quen của HTTP/1.1. HTTP/2 giữ một connection và chờ TCP gửi lại gói."
    - "HTTP/2 chạy trên TCP, và TCP luôn gửi lại gói bị mất. Chạy trên UDP là HTTP/3 với QUIC."
---

## Trả lời ngắn

HTTP/2 cho nhiều request chạy song song trên một kết nối TCP, còn HTTP/1.1 phải xử lý lần lượt. HTTP/3 thay TCP bằng QUIC để mất gói không chặn mọi stream.

```mermaid
flowchart TD
  H1["HTTP/1.1<br/>1 request mỗi lúc"] -->|"multiplexing, HPACK"| H2["HTTP/2<br/>nhiều stream, 1 TCP"]
  H2 -->|"mất một gói TCP"| B["mọi stream cùng chờ"]
  H2 -->|"thay TCP bằng QUIC"| H3["HTTP/3 trên UDP"]
  H3 --> I["HOL chỉ trong stream"]
```

**3 ý phải nói:**

1. HTTP/1.1: một request mỗi lúc.
2. HTTP/2: mất gói TCP thì cùng chờ.
3. HTTP/3: chỉ chặn đúng luồng đó.

## 1. HTTP/2 tải 30 ảnh trên một kết nối

Mở tab Network của trang có 30 ảnh chạy HTTP/1.1. Browser thường mở 6 kết nối tới mỗi host, mỗi kết nối tải một ảnh, nên 24 ảnh phải chờ.

Với HTTP/2, cả 30 request đi chung một kết nối. Mỗi request là một stream, được cắt thành frame nhị phân có ghi số stream nên gửi xen kẽ được. Header được nén bằng HPACK.

## 2. Mất một gói TCP chặn mọi stream HTTP/2

TCP giao byte đúng thứ tự và không biết bên trong có stream. Mất gói chứa ảnh số 3 thì dữ liệu ảnh khác đến sau cũng phải chờ gửi lại gói đó, gọi là head-of-line blocking (HOL).

HTTP/3 chạy trên QUIC, một giao thức dùng UDP. QUIC giữ thứ tự riêng cho từng stream, nên chỉ ảnh số 3 phải chờ.

## 3. Bật HTTP/2 trong Spring Boot và chọn load balancer cho gRPC

Spring Boot bật HTTP/2 bằng `server.http2.enabled=true`. HTTP/3 thường được bật ở CDN hoặc reverse proxy.

gRPC chạy trên HTTP/2 và giữ kết nối rất lâu. Load balancer chỉ chia theo kết nối dễ dồn request vào một instance, nên cần loại chia theo từng request (L7).

## Câu hỏi nối tiếp

- **HTTP/2 còn cần gộp file, chia domain?** Thường không. Chia domain còn làm mất lợi ích của kết nối chung.
- **Đổi Wi-Fi sang 4G có giữ được kết nối không?** QUIC giữ được, vì connection ID không gắn với IP.
- **Server push của HTTP/2 còn dùng không?** Gần như bỏ; dùng `103 Early Hints`.
- **Bẫy:** Nói HTTP/2 đã hết head-of-line blocking là thiếu. Ở tầng TCP, mất một gói vẫn chặn cả kết nối.
