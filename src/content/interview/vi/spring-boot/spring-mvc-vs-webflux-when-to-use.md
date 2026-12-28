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

Spring MVC giữ một thread cho mỗi request. WebFlux dùng vài thread event loop phục vụ nhiều kết nối, và chỉ có lợi khi cả chuỗi gọi đều non-blocking.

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

## 1. Thread làm gì trong lúc chờ database

Tomcat mặc định có tối đa 200 thread. Nếu 200 request cùng đang chờ database, request thứ 201 phải đợi dù CPU gần như rảnh. WebFlux trả thread về trong lúc chờ, khi có dữ liệu mới chạy tiếp.

```java
@GetMapping("/orders/{id}")              // MVC
Order get(@PathVariable Long id) { return repo.findById(id).orElseThrow(); }

@GetMapping("/orders/{id}")              // WebFlux
Mono<Order> get(@PathVariable Long id) { return repo.findById(id); }
```

Ở bản MVC, `findById` giữ thread tới khi có kết quả. Ở bản WebFlux, method trả ngay một `Mono`, tức 0 hoặc 1 phần tử sẽ tới sau. Nhiều phần tử thì dùng `Flux`.

## 2. Lời gọi JDBC làm nghẽn event loop

Máy 8 core thường chỉ có 8 thread event loop. Tám câu SQL chạy 2 giây qua JDBC giữ hết chúng, và mọi request khác đứng yên 2 giây. Bọc lời gọi trong `Mono` thì thread vẫn bị giữ. Muốn non-blocking phải chuyển sang R2DBC, tức là viết lại tầng dữ liệu.

## 3. Chọn WebFlux cho gateway và kết nối mở lâu

WebFlux hợp với API gateway, SSE, streaming: nhiều kết nối mở lâu, chủ yếu chờ service khác. Đổi lại, code khó đọc và khó debug hơn.

App CRUD dùng JPA thì nên ở lại MVC. Nếu thiếu thread vì chờ I/O, thử `spring.threads.virtual.enabled=true` trước, code vẫn giữ nguyên.

## Câu hỏi nối tiếp

- **Có cả hai starter thì Boot chọn gì?** Spring MVC.
- **Virtual thread thay đổi gì?** MVC chịu được nhiều request chờ I/O hơn, nên ít lý do chuyển sang WebFlux.
- **Bẫy:** Chuyển sang WebFlux để từng request nhanh hơn sẽ thất vọng. Câu SQL 2 giây vẫn mất 2 giây, chỉ cần ít thread hơn.
