---
title: "Giao tiếp trong system design, phần 1: đường đi của một message, Protobuf, REST hay gRPC"
description: "Năm điều cần cân nhắc khi các thành phần nói chuyện với nhau, đường đi của một message qua serialization, protocol, mô hình xử lý và network I/O, Reactor pattern (không phải Actor model), HTTP/2, JSON hay Protobuf và luật tương thích, REST hay gRPC giữa backend, và cái bẫy load balancing gRPC trên Kubernetes."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [system-design, grpc, protobuf, rest, http2, serialization]
---

> Cụm bài **Giao tiếp trong system design**: **1. Đường đi của một message, REST hay gRPC** · [2. Bất đồng bộ, realtime và case study phát hiện gian lận](/posts/giao-tiep-realtime-va-message-broker)

:::summary
```mermaid
flowchart LR
  A["Logic"] --> B["Serialization"] --> C["Protocol"] --> D["Mô hình xử lý"] --> E["Network I/O"]
  E --> N(("Mạng"))
```

- Năm điều cân nhắc: **delivery guarantee, tương thích, hiệu năng, xử lý lỗi, bảo mật**.
- Message đi qua logic → serialization → protocol → mô hình xử lý → network I/O.
- Protobuf: **không bao giờ đổi số thứ tự hay kiểu của field đã có**.
- REST cho API công khai và đa số service; gRPC cho đường gọi nội bộ nóng hoặc streaming.
- gRPC qua Service của Kubernetes dồn mọi request vào một pod.

**Đọc tiếp nếu:** bạn đang chọn giữa REST và gRPC, hay sắp sửa một file `.proto` đã có client dùng.
:::

::::sheet
### Năm điều cần cân nhắc
Khi hai thành phần nói chuyện, hỏi năm câu trước khi chọn công nghệ. Trong thực tế **đừng đặt hiệu năng lên đầu**: nhanh hơn 20% mà đội không debug được là lựa chọn tồi.

- Delivery guarantee: không retry là at-most-once, có retry là at-least-once
- Tương thích: client cũ, server mới sống chung khi rolling deploy
- Hiệu năng, xử lý lỗi (timeout, retry, circuit breaker)
- Bảo mật: TLS hoặc mTLS giữa service

### Đường đi của một message
Mỗi lần gọi đi qua cùng một chuỗi **tầng** ở hai phía, mỗi tầng gánh một mối lo. Phía nhận đi ngược lại.

```mermaid
flowchart TD
  A["Logic: timeout, retry"] --> B["Serialization: JSON, Protobuf"]
  B --> C["Protocol: HTTP/1.1, HTTP/2"]
  C --> D["Mô hình xử lý: thread, Reactor"]
  D --> E["Network I/O: blocking, epoll"]
  E --> F(("Mạng"))
```

### Reactor không phải Actor
**Reactor** tách việc chờ I/O (event loop) khỏi việc tính toán (worker pool). **Actor model** là mô hình lập trình đồng thời khác hẳn; gọi chúng là một là sai.

| | Reactor | Actor model |
| --- | --- | --- |
| Loại | Mẫu xử lý I/O | Mô hình lập trình đồng thời |
| Đơn vị | Kết nối và sự kiện I/O | Actor và message |
| Ví dụ | Netty, event loop | Akka, Erlang |

### JSON hay Protobuf
JSON là text, đọc được, tương thích dễ. **Protobuf** là binary, nhỏ và nhanh hơn vài lần, nhưng cần schema và giữ luật tương thích nghiêm ngặt.

```protobuf
message User {
  int64 id = 1;      // field nhận diện bằng SỐ
  string name = 2;
  reserved 3;        // field đã xoá: giữ số
  reserved "email";  // và giữ cả tên
  string phone = 4;  // thêm field số mới: an toàn
}
```

### REST hay gRPC
REST hợp API công khai và trình duyệt; **gRPC** (HTTP/2 + Protobuf) hợp service nội bộ tải cao, cần streaming, cần hợp đồng chặt. Cái giá của gRPC nằm ở **vận hành**.

| | REST | gRPC |
| --- | --- | --- |
| Tương thích | Mọi trình duyệt, công cụ | Trình duyệt cần gRPC-Web |
| Debug | curl được | Cần `grpcurl`, reflection |
| Load balancing | L4 hay L7 đều được | Cần L7 hoặc phía client |

### Ghi nhớ
- HTTP/2: multiplexing, nén header HPACK, binary framing.
- HTTP/2 server push đã bị Chrome gỡ từ bản 106.
- REST trên HTTP/2 lấy multiplexing mà không đổi code.
- Virtual thread: code blocking, runtime multiplex lên epoll.
### Điểm phỏng vấn
- Khi nào chọn gRPC? → Service nội bộ tải cao, streaming, hợp đồng chặt.
- Luật vàng Protobuf? → Không đổi số thứ tự hay kiểu field đã có.
- Reactor khác Actor? → Reactor xử lý I/O, Actor là mô hình đồng thời.
### Lỗi thường gặp
- gRPC qua `ClusterIP` dồn tải vào một pod vì connection HTTP/2 sống lâu.
- Dùng lại số field Protobuf đã xoá, đọc nhầm dữ liệu cũ.
- Chọn giao thức chỉ vì nhanh hơn, bỏ qua chi phí vận hành.
::::

## 1. Vấn đề

Service định giá chuyển sang gRPC để chịu **30.000 RPS**. Scale từ 3 lên 10 pod, p99 không giảm: 7 pod mới gần như không nhận request nào. Cùng tháng, một PR "đổi tên field cho rõ" làm app cũ đọc số điện thoại vào ô email.

## 2. Ý chính

Cách các thành phần nói chuyện là quyết định kiến trúc khó đổi nhất sau database. Hỏi năm câu trước khi chọn công nghệ: mất hay trùng message thì sao, client cũ và server mới có sống chung được không, cần nhanh tới đâu, lỗi báo thế nào, mã hoá và xác thực ra sao.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| REST + JSON | API công khai, đối tác, mobile, đa số service nội bộ | đường gọi nội bộ hàng chục nghìn RPS, message nhỏ |
| REST trên HTTP/2 | muốn multiplexing, nén header mà không đổi cách lập trình | LB cũ không hiểu HTTP/2 |
| gRPC + Protobuf | nội bộ tải cao, streaming, đội đa ngôn ngữ cần hợp đồng chặt | trình duyệt gọi thẳng (cần gRPC-Web và proxy) |

### 2.1 Protobuf tương thích thế nào?

Trên đường truyền, field Protobuf được nhận diện bằng **số thứ tự**, không phải tên.

- **Thêm** field với số mới: an toàn, bên cũ bỏ qua field lạ.
- **Đổi số** hay **đổi kiểu**: vỡ, thường không có lỗi nào báo.
- **Xoá** field: đánh dấu `reserved` cả số lẫn tên để không ai dùng lại.
- Đổi tên giữ số: binary vẫn chạy, nhưng JSON mapping của Protobuf vỡ.

### 2.2 Vì sao gRPC dồn vào một pod?

Service `ClusterIP` cân bằng ở tầng 4, theo **connection**. gRPC ghép mọi request lên một connection HTTP/2 sống lâu, nên client nào bám pod nấy. Sửa: cân bằng phía client (headless Service + `round_robin`), L7 proxy hoặc service mesh (Envoy, Linkerd), hoặc giới hạn tuổi connection (`MAX_CONNECTION_AGE`).

## 3. Trong Java

gRPC truyền **deadline** (hạn chót tuyệt đối) qua cả chuỗi gọi, nên service phía sau tự bỏ việc khi hết giờ.

```java
try {
    OrderReply reply = orderStub
        .withDeadlineAfter(300, TimeUnit.MILLISECONDS)   // cả chuỗi gọi dùng chung hạn này
        .getOrder(OrderRequest.newBuilder().setId(id).build());
    return reply;
} catch (StatusRuntimeException e) {
    switch (e.getStatus().getCode()) {
        case DEADLINE_EXCEEDED, UNAVAILABLE -> throw new PricingUnavailableException(id, e); // tạm thời
        case NOT_FOUND -> throw new OrderNotFoundException(id);                             // đầu vào sai
        default -> throw e;
    }
}
// server treo 1 s -> DEADLINE_EXCEEDED sau ~300 ms
```

REST trên HTTP/2 trong Spring Boot: `server.http2.enabled=true`. Ngôn ngữ khác: Go dùng `context.WithTimeout` truyền vào stub; Node.js `@grpc/grpc-js` có option `deadline`.

::::deep[Đường đi của một message: tầng nào gánh gì]
| Tầng | Gánh mối lo | Ví dụ lựa chọn |
| --- | --- | --- |
| Logic | xử lý lỗi | timeout, retry, fallback |
| Serialization | tương thích, hiệu năng | JSON, Protobuf, Avro |
| Protocol | delivery guarantee, bảo mật | HTTP/1.1, HTTP/2, AMQP, Kafka, MQTT |
| Mô hình xử lý | hiệu năng | thread-per-request, Reactor, virtual thread |
| Network I/O | hiệu quả | blocking, non-blocking, epoll |

- **Reactor** (Netty, Nginx, Redis): event loop theo dõi I/O trên nhiều **kết nối**, worker pool tính toán. **Actor** (Akka, Erlang) là mô hình lập trình: mỗi actor có hộp thư, xử lý từng **message**. Hai thứ khác nhau.
- Không retry là *at-most-once* (có thể mất); có retry là *at-least-once* (có thể trùng); muốn như *exactly-once* thì bên nhận phải idempotent.
- HTTP/2 server push gần như đã chết (Chrome gỡ năm 2022); server chủ động gửi thì dùng SSE, WebSocket hoặc gRPC streaming.
- Cái giá của gRPC: không curl được (cần `grpcurl`), chỉ khoảng 16 mã lỗi, LB hay WAF cũ có thể không hiểu HTTP/2 tới backend.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh file `.proto` và stub, client có deadline, test tương thích giữa bản cũ và bản mới.

**Tự kiểm trong code AI viết:**

- [ ] Không đổi số hay kiểu của field đã có; field xoá có `reserved` cả số lẫn tên.
- [ ] CI chạy `buf breaking` so với nhánh chính.
- [ ] Mọi lời gọi gRPC có deadline; lời gọi REST có connect và read timeout.
- [ ] gRPC trên Kubernetes có cân bằng theo request, không chỉ `ClusterIP`.
- [ ] Mã lỗi gRPC được ánh xạ: `UNAVAILABLE`, `DEADLINE_EXCEEDED` mới retry.

## 5. Bài tập

### Bài 1: Duyệt thay đổi `.proto`

AI mô tả PR: "đổi tên cho rõ, thêm phone, không ảnh hưởng client". Thay đổi nào phá vỡ client cũ? Sửa thế nào?

```protobuf
// trước
message User { string id = 1; string name = 2; int32 age = 3; string email = 4; }
// sau
message User { string id = 1; string full_name = 2; string age = 3; string phone = 4; }
```

::::deep[Lời giải Bài 1]
- `name` → `full_name` cùng số 2: binary **không vỡ**, nhưng **vỡ** với ai dùng JSON mapping, vì tên field JSON đổi.
- `age` từ `int32` sang `string`: **vỡ**, kiểu wire khác nhau.
- `phone` dùng lại số 4 của `email`: **vỡ nặng nhất**; client cũ đọc số điện thoại vào email mà không có lỗi nào.

Sửa: giữ `age` là `int32` (cần chuỗi thì thêm field số 5); `reserved 4; reserved "email";` rồi thêm `phone = 6`. Thêm `buf breaking` vào CI để PR kiểu này bị chặn tự động.
::::

### Bài 2: Đọc sự cố

Service định giá chạy gRPC sau Service `ClusterIP`. Scale từ 3 lên 10 pod, p99 vẫn 450 ms; dashboard: 3 pod cũ CPU 85%, 7 pod mới CPU 3%. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** cân bằng tầng 4 theo connection; client giữ connection HTTP/2 tới 3 pod cũ, pod mới không nhận gì.
- **15 phút:** rolling restart các client để chúng mở connection mới, rải lại tải.
- **Sửa gốc:** headless Service + client `round_robin`, hoặc service mesh cân bằng theo request; đặt `MAX_CONNECTION_AGE` ở server để client định kỳ kết nối lại; alert khi CPU giữa các pod lệch nhiều.
::::

## Tóm tắt

- Năm điều cân nhắc; hiệu năng không đứng đầu.
- Protobuf: không đổi số hay kiểu field; xoá thì `reserved`.
- REST ra ngoài và cho đa số service; gRPC cho đường nóng hoặc streaming.
- gRPC luôn có deadline.
- gRPC trên Kubernetes cần cân bằng theo request.

Đọc thêm: [Phần 2: Bất đồng bộ, realtime và case study phát hiện gian lận](/posts/giao-tiep-realtime-va-message-broker).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| serialization | /ˌsɪr.i.ə.ləˈzeɪ.ʃən/ | chuyển object thành byte | "Protobuf serialization is smaller and faster than JSON." |
| backward compatible | /ˈbæk.wɚd kəmˈpæt.ə.bəl/ | tương thích ngược | "Adding a new field with a new number is backward compatible." |
| breaking change | /ˈbreɪ.kɪŋ tʃeɪndʒ/ | thay đổi phá vỡ | "Reusing a field number is a breaking change." |
| event loop | /ɪˈvent luːp/ | vòng lặp sự kiện | "Never block the event loop with a JDBC call." |
| multiplexing | /ˈmʌl.tɪ.plek.sɪŋ/ | ghép nhiều luồng trên một kênh | "HTTP/2 multiplexes many requests over one connection." |
| head-of-line blocking | /hed əv laɪn ˈblɑː.kɪŋ/ | nghẽn đầu hàng | "QUIC removes TCP-level head-of-line blocking." |
| client-side load balancing | /ˈklaɪ.ənt saɪd loʊd ˈbæl.ən.sɪŋ/ | cân bằng tải phía client | "We enabled client-side load balancing with round robin." |
| deadline propagation | /ˈded.laɪn ˌprɑː.pəˈɡeɪ.ʃən/ | truyền hạn chót qua các bước | "Deadline propagation lets downstream services stop early." |
| code generation | /koʊd ˌdʒen.əˈreɪ.ʃən/ | sinh code | "gRPC needs code generation from the proto files." |
| wire format | /waɪr ˈfɔːr.mæt/ | định dạng trên đường truyền | "On the wire, fields are identified by number, not name." |
