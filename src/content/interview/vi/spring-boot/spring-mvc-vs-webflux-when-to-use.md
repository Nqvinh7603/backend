---
title: "Spring MVC và WebFlux khác nhau thế nào? Khi nào dùng WebFlux?"
level: mid
access: pro
order: 410
subtopic: web-mvc
tags: [webflux, spring-mvc, reactive]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-boot-embedded-tomcat-thread-per-request, resttemplate-vs-webclient-vs-restclient]
quiz:
  question: "Team có app CRUD dùng Spring MVC, JPA và PostgreSQL qua JDBC, tải vừa phải. Có người đề xuất chuyển sang WebFlux để nhanh hơn. Nhận xét nào đúng?"
  options:
    - "Nên chuyển: WebFlux làm mọi request nhanh hơn"
    - "Không nên: JPA/JDBC là blocking nên WebFlux không có lợi, lại khó debug hơn"
    - "Nên chuyển: chỉ cần đổi kiểu trả về sang `Mono` là xong"
    - "Không chuyển được vì WebFlux không hỗ trợ database quan hệ"
  answer: 1
  why: "WebFlux chỉ có lợi khi cả chuỗi gọi đều non-blocking. JPA và JDBC là blocking: gọi chúng trên event loop sẽ làm nghẽn cả app. Với app CRUD tải vừa, Spring MVC đơn giản và đủ dùng."
  wrong:
    - "WebFlux không giảm thời gian xử lý một request; nó chịu được nhiều kết nối hơn với ít thread."
    - "Bọc lời gọi blocking trong `Mono` không biến nó thành non-blocking; thread vẫn bị giữ."
    - "WebFlux dùng được database quan hệ qua R2DBC, nhưng phải đổi cả tầng truy cập dữ liệu."
---

## Trả lời ngắn

**Spring MVC**: blocking, một thread cho một request, chạy trên Tomcat. **WebFlux**: non-blocking, vài thread event loop phục vụ nhiều kết nối, mặc định trên Netty. WebFlux chỉ có lợi khi **cả chuỗi gọi** đều non-blocking.

| | Spring MVC | WebFlux |
|---|---|---|
| Mô hình | Thread-per-request | Event loop |
| Kiểu trả về | Object, `ResponseEntity` | `Mono`, `Flux` |
| Truy cập database | JDBC, JPA | R2DBC |
| Server mặc định | Tomcat | Netty |

**3 ý phải nói:**

1. MVC blocking, WebFlux non-blocking.
2. WebFlux cần mọi tầng non-blocking.
3. Dùng JPA/JDBC thì ở lại MVC.

## 1. Khác nhau trong code thế nào?

```java
@GetMapping("/orders/{id}")              // MVC
Order get(@PathVariable Long id) { return repo.findById(id).orElseThrow(); }

@GetMapping("/orders/{id}")              // WebFlux
Mono<Order> get(@PathVariable Long id) { return repo.findById(id); }
```

`Mono` là 0–1 phần tử, `Flux` là 0–N phần tử, đều tới sau.

## 2. Khi nào WebFlux đáng dùng?

- Rất nhiều kết nối mở lâu: streaming, SSE, API gateway.
- Chủ yếu chờ I/O từ service khác, ít tính toán.

Đổi lại: code khó đọc hơn, stack trace khó debug.

## 3. Vì sao không được block trong WebFlux?

Event loop chỉ có vài thread. Một lời gọi JDBC blocking giữ một thread là mọi request khác chậm theo.

## Câu hỏi nối tiếp

- **Có cả hai starter thì Boot chọn gì?** Spring MVC.
- **Virtual thread thay đổi gì?** MVC với virtual thread chịu được nhiều request chờ I/O mà vẫn viết code blocking, nên lý do chuyển sang WebFlux ít đi.
- **Bẫy:** "WebFlux làm request nhanh hơn." Nó không giảm latency của một request; nó phục vụ nhiều kết nối hơn với ít thread.
