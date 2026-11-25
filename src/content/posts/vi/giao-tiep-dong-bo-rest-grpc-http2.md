---
title: "Giao tiếp trong system design, phần 1: đường đi của một message, Protobuf, REST hay gRPC"
description: "Năm điều cần cân nhắc khi các thành phần nói chuyện với nhau, đường đi của một message qua serialization, protocol, mô hình xử lý và network I/O, Reactor pattern (không phải Actor model), HTTP/2, JSON hay Protobuf và luật tương thích, REST hay gRPC giữa backend, và cái bẫy cân bằng tải gRPC trên Kubernetes."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [system-design, grpc, protobuf, rest, http2, serialization]
---

> Cụm bài **Giao tiếp trong system design**: **1. Đường đi của một message, REST hay gRPC** · [2. Bất đồng bộ, realtime và case study phát hiện gian lận](/posts/giao-tiep-realtime-va-message-broker)

Cách các thành phần nói chuyện với nhau là quyết định kiến trúc khó đổi nhất sau database. Bài này tách một lần gọi thành từng tầng, rồi đi vào hai lựa chọn đồng bộ hay gặp nhất: JSON hay Protobuf, REST hay gRPC.

:::summary
- Năm điều cân nhắc: **delivery guarantee, tương thích, hiệu năng, xử lý lỗi, bảo mật**.
- Message đi qua: logic → serialization → protocol → mô hình xử lý → network I/O.
- Reactor tách chờ I/O khỏi tính toán; nó **không** phải Actor model.
- Protobuf: **không bao giờ đổi số thứ tự hay kiểu của field đã có**.
- REST cho API công khai; gRPC cho service nội bộ cần nhanh, streaming.
- Bẫy số 1: gRPC qua Service của Kubernetes dồn vào một pod.

**Hình dung:** gửi kiện hàng: đóng gói (serialization), hãng vận chuyển (protocol), nhân viên kho (threading), xe chở (network I/O).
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
| Cân bằng tải | L4 hay L7 đều được | Cần L7 hoặc phía client |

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

## 1. Năm điều cần cân nhắc

**Ý chính:** hỏi năm câu trước khi chọn công nghệ, và hiệu năng không phải câu đầu tiên.

| Cân nhắc | Câu hỏi |
| --- | --- |
| **Delivery guarantee** | Không retry là *at-most-once* (có thể mất); có retry là *at-least-once* (có thể trùng); muốn như *exactly-once* thì bên nhận phải idempotent ([idempotency trong hệ phân tán](/posts/idempotency-trong-he-thong-phan-tan)) |
| **Tương thích** | Client cũ và server mới sống chung được trong lúc rolling deploy? |
| **Hiệu năng** | Latency, throughput, CPU cho serialize, băng thông |
| **Xử lý lỗi** | Timeout, retry, mã lỗi rõ ràng, circuit breaker |
| **Bảo mật** | TLS hoặc mTLS giữa service, xác thực, phân quyền |

Một giao thức nhanh hơn 20% mà đội không debug được là lựa chọn tồi.

## 2. Đường đi của một message

**Ý chính:** mỗi tầng gánh một mối lo; chọn theo thứ tự network I/O → mô hình xử lý → protocol → serialization.

```mermaid
flowchart LR
  subgraph Client
    A[Logic] --> B[Serialization]
    B --> C[Protocol]
    C --> D[Mô hình xử lý]
    D --> E[Network I/O]
  end
  E --> N((Mạng))
  subgraph Server
    F[Network I/O] --> G[Mô hình xử lý]
    G --> H[Protocol]
    H --> I[Deserialization]
    I --> J[Logic]
  end
  N --> F
```

| Tầng | Gánh mối lo | Ví dụ lựa chọn |
| --- | --- | --- |
| Logic | Xử lý lỗi | Timeout, retry, fallback |
| Serialization | Tương thích, hiệu năng | JSON, Protobuf, Avro |
| Protocol | Delivery guarantee, hiệu quả, bảo mật | HTTP/1.1, HTTP/2, AMQP, Kafka protocol, MQTT |
| Mô hình xử lý | Hiệu năng | Thread-per-request, Reactor, virtual thread |
| Network I/O | Hiệu quả | Blocking, non-blocking, multiplexing (epoll) |

**Network I/O:** *multiplexing I/O* (một system call theo dõi nhiều kết nối) là nền của mọi server tải cao ([I/O model, epoll và file descriptor](/posts/io-model-epoll-va-file-descriptor)).

**Mô hình xử lý:**

| Mô hình | Cách chạy |
| --- | --- |
| Thread-per-request | Mỗi request một thread blocking; giới hạn bởi pool |
| Reactor (Netty, Nginx, Redis) | Event loop theo dõi I/O, *worker pool* tính toán |
| Virtual thread (Java 21) | Code blocking, runtime multiplex lên epoll |

:::pitfall[Reactor pattern không phải Actor model]{level=senior}
Reactor là mẫu xử lý I/O trên nhiều **kết nối**. Actor là mô hình lập trình đồng thời: mỗi actor có hộp thư, xử lý từng **message** một (Akka, Erlang).
:::

**Protocol:** HTTP/2 so với HTTP/1.1 có **multiplexing** (nhiều request trên một connection TCP), **nén header** (HPACK), **binary framing** và server push ([web và HTTP](/posts/web-va-rest-api)).

:::til[HTTP/2 server push gần như đã chết]{level=mid}
Chrome gỡ từ bản 106 (năm 2022). Server chủ động gửi: Server-Sent Events, WebSocket, gRPC server streaming; tài nguyên tĩnh: `103 Early Hints`.
:::

::::deep[Thread, Reactor vs Actor và server push]
- Reactor: *main reactor* nhận kết nối mới; *sub reactor* (event loop) theo dõi đọc/ghi trên nhiều kết nối; *worker pool* lo decode, tính toán, encode. Event loop chờ sự kiện sẵn sàng rồi gọi handler; actor có trạng thái riêng.
- Thread-per-request: thread vừa đọc socket vừa xử lý; đơn giản, nhưng nhiều thread thì tốn context switch. Chi tiết Tomcat, Netty và virtual thread ở [bài I/O model](/posts/io-model-epoll-va-file-descriptor).
- Hay gặp cách gọi "Reactor pattern (Actor model)". Đơn vị của Reactor là kết nối và sự kiện I/O; của Actor là actor và message, actor chỉ giao tiếp bằng gửi message. Một hệ thống actor có thể chạy trên nền reactor, nhưng gọi là một là sai; nói nhầm trong phỏng vấn dễ bị hỏi vặn.
- Server push hay được liệt kê như ưu điểm, nhưng bị gỡ vì ít trang dùng đúng và thường đẩy thừa dữ liệu. Bảng so sánh HTTP/1.1, 2, 3 đầy đủ ở bài web và HTTP.
::::

## 3. Serialization: JSON hay Protobuf

**Ý chính:** JSON dễ đọc, dễ tương thích; Protobuf nhỏ và nhanh hơn nhiều, đổi lại cần schema và luật tương thích nghiêm.

| | JSON (text) | Protobuf (binary) |
| --- | --- | --- |
| Tương thích | Thêm field thoải mái nếu bên đọc bỏ qua field lạ | Cao **nếu giữ luật** |
| Độ phức tạp | Thấp, schema tuỳ chọn, đọc bằng mắt được | Cần file `.proto`, sinh code, khó debug |
| Hiệu năng | Chậm hơn, to hơn | Nhỏ hơn vài lần, parse nhanh hơn |
| Khi nào dùng | API công khai, hiệu năng không quá gắt | Service nội bộ tải cao, message Kafka có schema registry |

Trên đường truyền, field Protobuf được nhận diện bằng **số thứ tự**, không phải tên:

| Thay đổi | Kết quả |
| --- | --- |
| Đổi số thứ tự | Đổi nghĩa dữ liệu |
| **Thêm** field với số mới | An toàn, bên cũ bỏ qua field lạ |
| **Xoá** field | Đánh dấu `reserved` cả số lẫn tên để không ai dùng lại |
| **Đổi kiểu** field | Hầu như luôn vỡ (`int32` và `int64` đọc được nhau nhưng có thể bị cắt số) |

::::deep[Một thay đổi Protobuf an toàn và một thay đổi phá vỡ]
Phiên bản 1:

```protobuf
syntax = "proto3";

message Order {
  string id = 1;
  int64 amount = 2;      // đơn vị nhỏ nhất của tiền tệ
  string note = 3;
}
```

Phiên bản 2 **an toàn**: xoá `note` nhưng giữ chỗ, thêm field mới với số mới.

```protobuf
message Order {
  reserved 3;
  reserved "note";
  string id = 1;
  int64 amount = 2;
  string currency = 4;   // client cũ không biết field 4, bỏ qua
  optional string coupon = 5;  // optional để phân biệt "không gửi" với chuỗi rỗng
}
```

Phiên bản **phá vỡ**: đổi `amount` sang số 4, hoặc đổi kiểu sang `string`. Client cũ gửi số tiền ở field 2, server mới đọc field 4 và thấy 0, hoặc parse lỗi. Bắt lỗi này tự động bằng `buf breaking` trong CI, hoặc để schema registry chặn ở chế độ `BACKWARD`.

Về phía JSON trong Spring Boot: `ObjectMapper` do Spring Boot cấu hình đã tắt `FAIL_ON_UNKNOWN_PROPERTIES`, nên client bỏ qua field lạ. Nhưng một `new ObjectMapper()` tự tạo thì vẫn bật, và một field mới phía server sẽ làm client đó ném lỗi. Đây là lỗi tương thích JSON hay gặp nhất.
::::

## 4. Giữa backend: REST hay gRPC

**Ý chính:** REST hợp với mọi thứ và đủ nhanh cho đa số; gRPC nhanh hơn, có streaming, nhưng khó vận hành hơn.

| | REST | gRPC |
| --- | --- | --- |
| Tương thích | Mọi trình duyệt, LB, công cụ | Trình duyệt cần gRPC-Web và proxy |
| Hiệu năng | Thường HTTP/1.1 với JSON | HTTP/2, Protobuf, streaming hai chiều |
| Độ phức tạp | Thấp | File `.proto`, sinh code |
| Cân bằng tải | L4 hay L7 đều được | Cần L7 hoặc phía client |

Hướng giữa: **REST trên HTTP/2** (`server.http2.enabled=true` trong Spring Boot) có multiplexing và nén header mà không đổi cách lập trình.

Quy tắc: REST ra ngoài và cho đa số service nội bộ; gRPC cho vài đường gọi nóng (hàng chục nghìn RPS) hoặc khi cần streaming.

:::pitfall[gRPC trên Kubernetes dồn hết vào một pod]{level=senior}
Service `ClusterIP` cân bằng ở tầng 4, theo **connection**; gRPC ghép mọi request lên một connection HTTP/2 sống lâu. Scale server lên 10 pod, pod mới vẫn rảnh.

| Cách sửa | Làm gì |
| --- | --- |
| Cân bằng phía client | Headless Service (`clusterIP: None`) + chính sách `round_robin` |
| L7 hoặc service mesh | Envoy, Linkerd, Istio cân bằng theo từng request HTTP/2 |
| Giới hạn tuổi connection | `MAX_CONNECTION_AGE` để client định kỳ kết nối lại |
:::

::::deep[Chi tiết cái giá của gRPC và cân bằng tải]
:::tradeoff[gRPC nhanh hơn, nhưng cái giá nằm ở vận hành]{level=senior}
Không curl được (cần `grpcurl` và bật reflection); chỉ khoảng 16 mã lỗi (`UNAVAILABLE`, `DEADLINE_EXCEEDED`...); LB, API gateway, WAF cũ có thể không hiểu HTTP/2 tới backend.
:::

- gRPC còn có gọi bất đồng bộ, quản lý phiên bản schema; ít công cụ hơn; hợp với đội đa ngôn ngữ cần hợp đồng chặt.
- gRPC thắng ở latency và CPU khi gọi nhiều, message nhỏ, và ở streaming. Lỗi nghiệp vụ phải ánh xạ cẩn thận vào các mã trạng thái. Đội cần quen quy trình sinh code và kiểm tra tương thích schema.
- Mỗi pod client gắn chặt vào một pod server. Headless Service làm DNS trả về IP của mọi pod.
- gRPC hay được giới thiệu là "hợp Kubernetes, có sẵn cân bằng tải phía client". Đúng là có sẵn, nhưng **phải bật**; mặc định thì không.
- L4 và L7 khác nhau thế nào, và idle timeout của LB hay NAT cắt connection sống lâu ra sao, có ở [Mạng máy tính cho backend](/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
::::

::::deep[Deadline và lỗi khi gọi gRPC từ Java]
gRPC truyền **deadline** (hạn chót tuyệt đối) qua mọi bước gọi, nên service phía sau biết còn bao nhiêu thời gian và tự bỏ việc khi hết hạn. Đây là cách làm "timeout theo ngân sách" mà REST phải tự xây bằng header.

```java
OrderReply reply = orderStub
        .withDeadlineAfter(300, TimeUnit.MILLISECONDS)   // cả chuỗi gọi phía sau dùng chung hạn chót này
        .getOrder(OrderRequest.newBuilder().setId(id).build());
```

Khi gọi lỗi, client nhận `StatusRuntimeException`:

- `UNAVAILABLE`: server không tới được, an toàn để retry với backoff.
- `DEADLINE_EXCEEDED`: hết hạn chót; retry chỉ khi thao tác idempotent và còn ngân sách thời gian.
- `INVALID_ARGUMENT`, `NOT_FOUND`, `FAILED_PRECONDITION`: lỗi nghiệp vụ, không retry.

gRPC có sẵn cấu hình retry trong service config (số lần, mã lỗi được retry, backoff), nhưng chỉ nên bật cho method idempotent. Cách thiết kế timeout và retry chung ở bài [timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).
::::

## Bài tập

### Bài 1: Chọn giao thức cho ba tình huống

**Đề:** chọn REST hay gRPC, JSON hay Protobuf, và giải thích: (a) API cho đối tác bên ngoài tích hợp thanh toán; (b) service định giá được 5 service Java khác gọi tổng cộng 30K RPS, mỗi lần trả về vài trăm byte; (c) ứng dụng mobile tải danh sách sản phẩm.

::::deep[Lời giải bài 1]
- **(a) REST + JSON.** Đối tác dùng đủ loại ngôn ngữ và công cụ, cần đọc được tài liệu OpenAPI, thử bằng curl. Tương thích và dễ tích hợp quan trọng hơn vài mili giây. Thêm idempotency key và chữ ký request.
- **(b) gRPC + Protobuf.** Nội bộ, tải cao, message nhỏ: lợi ích về CPU serialize và multiplexing rõ rệt. Hợp đồng chặt giúp 5 đội không vỡ nhau. Nhớ bật cân bằng tải theo request (mục 4) và đặt deadline.
- **(c) REST + JSON qua HTTP/2** là mặc định an toàn: CDN, cache HTTP, công cụ debug đều sẵn. Chỉ cân nhắc gRPC hoặc Protobuf nếu đo thấy băng thông di động là vấn đề thật; khi đó vẫn cần một lớp gateway cho web.
::::

### Bài 2: Review một thay đổi file .proto

**Đề:** một PR đổi message sau. Thay đổi nào phá vỡ client cũ?

```protobuf
// trước
message User { string id = 1; string name = 2; int32 age = 3; string email = 4; }
// sau
message User { string id = 1; string full_name = 2; string age = 3; string phone = 4; }
```

::::deep[Lời giải bài 2]
- `name` → `full_name` cùng số 2: **không vỡ** trên đường truyền binary (số giữ nguyên), nhưng **vỡ** nếu có ai dùng JSON mapping của Protobuf, vì tên field JSON đổi.
- `age` từ `int32` sang `string` cùng số 3: **vỡ**. Kiểu wire khác nhau, client cũ parse sai hoặc bỏ qua.
- `email` bị thay bằng `phone` dùng lại số 4: **vỡ nặng nhất**, vì client cũ sẽ đọc số điện thoại vào field email mà không có lỗi nào báo.

Sửa: giữ `age` là `int32`, nếu cần chuỗi thì thêm field mới số 5; xoá `email` bằng `reserved 4; reserved "email";` và thêm `phone = 6`. Thêm `buf breaking` vào CI để PR kiểu này bị chặn tự động.
::::

## Ghi nhớ

- [ ] Năm điều cân nhắc; hiệu năng không đứng đầu.
- [ ] Mỗi tầng trên đường đi của message gánh một mối lo.
- [ ] Reactor là mẫu xử lý I/O, Actor là mô hình lập trình đồng thời.
- [ ] Protobuf: không đổi số hay kiểu field; xoá thì `reserved`.
- [ ] REST ra ngoài, gRPC cho đường gọi nội bộ nóng hoặc streaming.
- [ ] gRPC trên Kubernetes: bật cân bằng theo request, nếu không sẽ dồn vào một pod.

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
