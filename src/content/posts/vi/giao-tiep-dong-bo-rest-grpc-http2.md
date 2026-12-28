---
title: "Giao tiếp trong system design, phần 1: đường đi của một message, Protobuf, REST hay gRPC"
description: "Chuyển sang gRPC để chịu 30.000 request mỗi giây, tăng từ 3 lên 10 pod mà 7 pod mới ngồi không. Bài này gỡ chuyện đó trước, rồi nói về luật sửa file .proto, deadline, và lúc nào REST vẫn là lựa chọn nên giữ."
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
REST vẫn đủ cho API công khai và phần lớn service nội bộ. gRPC đáng dùng ở đường gọi nội bộ rất nóng hoặc cần streaming, và nó kéo theo hai việc phải lo: chia tải theo từng request, và giữ nguyên số của field trong file `.proto`. Dùng cái nào thì mỗi lời gọi cũng phải có hạn chót.
:::

::::sheet
### Năm tiêu chí chọn cách giao tiếp giữa các service
Hãy xét delivery guarantee, tương thích, hiệu năng, xử lý lỗi và bảo mật. Đừng đặt hiệu năng lên đầu, vì nhanh mà đội không debug được thì vẫn là lựa chọn kém.

- Không retry là at-most-once, có retry thì message có thể đến hai lần (at-least-once).
- Client cũ và server mới phải chạy chung được khi rolling deploy.
- Xử lý lỗi gồm timeout, retry và circuit breaker.
- Bảo mật giữa các service dùng TLS hoặc mTLS.

### Các tầng một message đi qua khi gọi service
Mỗi lời gọi đi qua cùng một chuỗi tầng ở hai phía, mỗi tầng lo một việc riêng.

```mermaid
flowchart TD
  A["Logic: timeout, retry"] --> B["Serialization: JSON, Protobuf"]
  B --> C["Protocol: HTTP/1.1, HTTP/2"]
  C --> D["Mô hình xử lý: thread, Reactor"]
  D --> E["Network I/O: blocking, epoll"]
  E --> F(("Mạng"))
```

### Reactor pattern và Actor model khác nhau thế nào
**Reactor** tách việc chờ I/O (event loop) khỏi việc tính toán (worker pool). **Actor model** là mô hình lập trình đồng thời, các actor gửi message cho nhau.

| | Reactor | Actor model |
| --- | --- | --- |
| Loại | Mẫu xử lý I/O | Mô hình lập trình đồng thời |
| Đơn vị | Kết nối và sự kiện I/O | Actor và message |
| Ví dụ | Netty, event loop | Akka, Erlang |

### JSON và Protobuf khác nhau thế nào
JSON là text nên dễ đọc và dễ giữ tương thích. **Protobuf** là dạng nhị phân, nhỏ và nhanh hơn, nhưng cần schema và phải theo luật tương thích chặt.

```protobuf
message User {
  int64 id = 1;      // field nhận diện bằng SỐ
  string name = 2;
  reserved 3;        // field đã xoá: giữ số
  reserved "email";  // và giữ cả tên
  string phone = 4;  // thêm field số mới: an toàn
}
```

### Khi nào dùng REST, khi nào dùng gRPC
REST hợp với API công khai và trình duyệt. **gRPC** (HTTP/2 và Protobuf) hợp với service nội bộ tải cao, cần streaming hoặc hợp đồng chặt, đổi lại vận hành khó hơn.

| | REST | gRPC |
| --- | --- | --- |
| Tương thích | Mọi trình duyệt, công cụ | Trình duyệt cần gRPC-Web |
| Debug | Gọi được bằng `curl` | Cần `grpcurl`, reflection |
| Load balancing | L4 đủ với HTTP/1.1 | Cần L7 hoặc chia ở client |

### Ghi nhớ
- HTTP/2 có multiplexing, nén header bằng HPACK và đóng gói nhị phân.
- Chrome đã gỡ HTTP/2 server push từ bản 106.
- REST trên HTTP/2 cũng có multiplexing mà không phải đổi code.
- Virtual thread cho viết code blocking, runtime chờ I/O bằng epoll.
### Điểm phỏng vấn
- Khi nào chọn gRPC? → Khi service nội bộ tải cao, cần streaming hoặc hợp đồng chặt.
- Luật quan trọng nhất khi sửa `.proto`? → Không đổi số hay kiểu của field đã có.
- Reactor khác Actor model ở đâu? → Reactor xử lý I/O, Actor là mô hình đồng thời.
### Lỗi thường gặp
- Gọi gRPC qua `ClusterIP` làm tải dồn vào vài pod, vì kết nối HTTP/2 sống lâu.
- Dùng lại số của field Protobuf đã xoá, khiến bên cũ đọc sai dữ liệu.
- Chọn giao thức chỉ vì nhanh hơn mà bỏ qua chi phí vận hành.
::::

Service định giá vừa chuyển sang gRPC để chịu 30.000 request mỗi giây. Ngày đầu tải lên cao, team tăng từ 3 lên 10 pod rồi chờ p99 giảm. Nó đứng yên ở 450 ms. Mở dashboard ra: 3 pod cũ chạy 85% CPU, 7 pod mới 3%.

Autoscaling không hỏng, và code cũng không hỏng.

## ClusterIP không chia đều tải cho gRPC

Service kiểu `ClusterIP` của Kubernetes chia tải theo kết nối. Mỗi khi có kết nối TCP mới, nó chọn một pod, và từ đó mọi thứ trên kết nối ấy đi về pod đã chọn. Với HTTP/1.1, client mở nhiều kết nối và thay chúng thường xuyên, nên tải tự rải ra.

gRPC chạy trên HTTP/2, vốn cho nhiều request đi xen nhau trên một kết nối. Client mở một kết nối tới một pod rồi dùng nó cả ngày. Pod tạo ra sau không nhận được kết nối nào.

Trong 15 phút đầu, khởi động lại dần các client để chúng nối lại là tải rải ra. Cách lâu dài là chia theo từng request, và có hai đường. Đã có service mesh như Linkerd, hay một proxy hiểu HTTP/2 như Envoy, thì để nó làm. Chưa có thì cho client tự chia: Service kiểu headless trả về địa chỉ của mọi pod, client bật `round_robin`. Với cách này nhớ đặt thêm `MAX_CONNECTION_AGE` ở server, vì client thường chỉ hỏi lại danh sách địa chỉ khi có kết nối bị đóng. Thiếu nó thì pod mới vẫn có thể không nhận được request.

## Protobuf nhận diện field bằng số trong file .proto

Thay đổi lớn thứ hai khi bỏ JSON là message không còn chứa tên field. JSON gửi kèm tên `"email"`. Protobuf chỉ gửi số 4 cùng giá trị, bên nhận tra file `.proto` của mình xem số 4 là gì. Nhờ vậy nó nhỏ và nhanh hơn, nhưng cũng vì vậy mà sửa file `.proto` dễ gây lỗi hơn nhiều người nghĩ.

Trong lúc deploy cuốn chiếu, bản cũ và bản mới luôn sống chung một thời gian, chưa kể app trên điện thoại khách có khi cả năm không cập nhật. Thêm field với số mới thì an toàn, bên cũ gặp số lạ sẽ bỏ qua. Đổi số, đổi kiểu, hay lấy lại số của một field đã xoá thì bên cũ đọc sai, và thường không có lỗi nào hiện ra. Khi xoá field, ghi `reserved` cho cả số và tên để không ai dùng lại.

Luật này rất dễ quên. Cho `buf breaking` chạy trong CI, so file `.proto` với nhánh chính, là chặn được gần hết.

## Deadline của gRPC truyền qua cả chuỗi service

Phần mình thích ở gRPC là deadline. Bạn nói "việc này phải xong trong 300 ms", và hạn đó đi theo lời gọi sang service kế tiếp, rồi kế tiếp nữa. Service ở cuối chuỗi biết không còn ai chờ thì bỏ việc, khỏi tính cho xong một kết quả không ai lấy.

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

gRPC không có hạn mặc định. Quên đặt là chờ vô hạn, nên hãy coi lời gọi thiếu deadline như một lỗi khi duyệt code. Phía REST cũng vậy, cần đủ connect timeout và read timeout.

## Khi nào dùng REST, khi nào dùng gRPC

Một lời gọi đi qua cùng một chuỗi bước, dù dùng cái nào:

```mermaid
flowchart LR
  A["Logic"] --> B["Serialization"] --> C["Protocol"] --> D["Mô hình xử lý"] --> E["Network I/O"]
  E --> N(("Mạng"))
```

REST với gRPC khác nhau ở bước đóng gói (JSON hay Protobuf) và bước giao thức (HTTP/1.1 hay HTTP/2). Các bước còn lại giống nhau. Vậy nên trước khi đổi, hãy đo xem thời gian đang mất ở đâu. Nếu p99 là 200 ms và 180 ms nằm ở câu query thì đổi cách đóng gói chẳng được gì.

Mình bắt đầu bằng REST cho API công khai, cho đối tác, cho mobile và cho phần lớn service nội bộ. Ai cũng gọi được bằng `curl`, lỗi đọc là hiểu, proxy nào cũng hiểu nó. Muốn nhiều request chung kết nối thì bật `server.http2.enabled=true` ở server và dùng client hỗ trợ HTTP/2, code xử lý không phải đổi.

gRPC đáng dùng khi service nội bộ gọi nhau hàng chục nghìn lần mỗi giây với message nhỏ, khi cần đẩy dữ liệu liên tục hai chiều, hoặc khi nhiều đội viết nhiều ngôn ngữ và cần một file mô tả API chung để sinh code. Đổi lại, trình duyệt không gọi thẳng được, gỡ lỗi phải có `grpcurl`, và bạn phải tự lo chia tải như ở trên. Trộn cả hai là chuyện bình thường: REST ở ngoài, gRPC ở vài lời gọi nội bộ có tải cao.

## Bài tập

### Bài 1: Tìm thay đổi `.proto` làm hỏng client cũ

AI mô tả PR: "đổi tên cho rõ, thêm phone, không ảnh hưởng client". Thay đổi nào làm hỏng client cũ, và sửa thế nào?

```protobuf
// trước
message User { string id = 1; string name = 2; int32 age = 3; string email = 4; }
// sau
message User { string id = 1; string full_name = 2; string age = 3; string phone = 4; }
```

::::deep[Lời giải Bài 1]
Nặng nhất là `phone` lấy lại số 4 của `email`. Cả hai đều là chuỗi, nên app cũ đọc số điện thoại vào ô email mà không báo gì.

`age` đổi từ `int32` sang `string` thì cách đóng gói khác nhau. Bên cũ không nhận ra field số 3 nữa, và tuổi thành 0.

`name` thành `full_name` giữ nguyên số 2 nên dạng nhị phân vẫn chạy. Nó hỏng với ai chuyển message sang JSON, vì JSON gửi theo tên field. Code đang gọi `getName()` cũng phải sửa khi sinh lại từ file mới.

Sửa: giữ `name` và `age` như cũ, ghi `reserved 4; reserved "email";` rồi thêm `phone = 5`. Thêm `buf breaking` vào CI.
::::

### Bài 2: Retry lời gọi thanh toán khi hết deadline

Payment service đôi lúc trả lời chậm. AI thêm đoạn này vào chỗ gọi thanh toán, ghi "lỗi tạm thời thì thử lại, tăng độ ổn định". Chuyện gì có thể xảy ra với khách?

```java
for (int i = 0; i < 3; i++) {
    try {
        return paymentStub.withDeadlineAfter(300, TimeUnit.MILLISECONDS).charge(request);
    } catch (StatusRuntimeException e) {
        Status.Code code = e.getStatus().getCode();
        if (code != Status.Code.DEADLINE_EXCEEDED && code != Status.Code.UNAVAILABLE) throw e;
    }
}
throw new PaymentUnavailableException(request.getOrderId());
```

::::deep[Lời giải Bài 2]
`DEADLINE_EXCEEDED` chỉ nói rằng mình đã thôi chờ. Bên kia có thể đã trừ tiền xong ở mili giây thứ 310. Thử lại thì khách có thể bị trừ tiền hai hoặc ba lần.

Lời gọi chỉ đọc thì thử lại thoải mái. Lời gọi làm thay đổi dữ liệu phải gửi kèm một idempotency key giống nhau cho cả ba lần, và bên nhận phải kiểm tra key đó.

Còn hai chỗ nữa. Ba lần liền nhau không nghỉ sẽ dồn thêm tải lên service đang chậm, nên cần chờ một lúc giữa các lần, có thêm chút ngẫu nhiên. Và mỗi lần có hạn riêng 300 ms, cộng lại thành 900 ms, trong khi người gọi phía trên có thể đã bỏ đi từ lâu. Đặt một hạn chung cho cả vòng lặp.
::::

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
