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

**HTTP/1.1** chạy **một request mỗi lúc trên một kết nối**. **HTTP/2** chạy **nhiều request song song** trên một kết nối; **HTTP/3** dùng **QUIC (UDP)** để mất gói không chặn nhau.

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

## 1. Ba phiên bản khác nhau thế nào?

Giống đường một làn, đường nhiều làn chung một trạm thu phí, và nhiều làn có trạm riêng.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Định dạng | Chữ | Nhị phân | Nhị phân |
| Song song | 1 request/kết nối | Nhiều luồng | Nhiều luồng độc lập |
| Chạy trên | TCP | TCP | QUIC (UDP) |

## 2. HTTP/2 còn chặn nhau ở đâu?

TCP giao dữ liệu **đúng thứ tự byte**: mất một gói thì **mọi luồng** trên kết nối chờ gửi lại. QUIC giữ thứ tự dữ liệu riêng cho từng luồng nên mất gói **chỉ chặn luồng đó**.

## 3. Backend cần biết gì?

- **gRPC chạy trên HTTP/2**: kết nối sống lâu, cần load balancer theo request.
- **Server push** của HTTP/2 gần như bỏ; dùng `103 Early Hints`.
- **Spring Boot**: bật bằng `server.http2.enabled=true`.

## Câu hỏi nối tiếp

- **HTTP/2 còn cần gộp file, chia domain?** Không, các mẹo đó còn phản tác dụng.
- **Đổi Wi-Fi sang 4G giữ được kết nối?** Với QUIC có, nhờ connection ID không gắn với IP.
- **Bẫy:** "HTTP/2 hết hẳn chuyện chặn nhau." Nó chỉ dời vấn đề xuống tầng TCP.
