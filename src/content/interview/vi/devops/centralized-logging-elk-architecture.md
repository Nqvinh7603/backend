---
title: "Thiết kế hệ thống log tập trung cho hàng trăm microservice thế nào, và xử lý khi Elasticsearch đầy?"
level: senior
access: pro
order: 540
subtopic: observability
tags: [logging, elk, observability, architecture]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, traceid-mdc-request-logging, logs-metrics-traces-incident-debug]
quiz:
  question: "Hàng trăm service ghi log; thỉnh thoảng có đợt log tăng vọt làm Elasticsearch không ghi kịp. Thêm thành phần nào vào luồng để chịu đột biến?"
  options:
    - "Kafka làm buffer bền giữa agent thu log và tầng xử lý"
    - "Cho mỗi app ghi log thẳng vào Elasticsearch qua HTTP"
    - "Ghi log ra file trong container rồi gửi đi lúc rảnh"
    - "Hạ log level xuống DEBUG để thấy rõ hơn lúc quá tải"
  answer: 0
  why: "Kafka giữ log bền khi kho phía sau chậm, nên đợt đột biến không làm mất log. App ghi thẳng vào ES thì ES chậm sẽ kéo app chậm theo và log bị rơi."
---

## Trả lời ngắn

App ghi **JSON ra stdout**, agent **DaemonSet** (Fluent Bit, Vector) thu log, đẩy qua **Kafka** làm buffer, tầng xử lý lọc và **che PII**, rồi ghi vào **Elasticsearch/OpenSearch hoặc Loki**. Chi phí kiểm soát bằng **schema chung**, **phân tầng theo tuổi** và retention theo loại log.

```mermaid
flowchart TD
  A["App: JSON ra stdout"] --> F["Agent DaemonSet<br/>Fluent Bit, Vector"]
  F --> K["Kafka: buffer bền"]
  K --> P["Xử lý: lọc, che PII"]
  P --> S["ES/OpenSearch hoặc Loki"]
  S --> U["Kibana / Grafana"]
```

**3 ý phải nói:**

1. Luồng **stdout → agent DaemonSet → Kafka → xử lý → kho → UI**; Kafka giúp chịu **đột biến** log.
2. **Schema chung** cho mọi service (JSON, `traceId`, UTC); che PII ở tầng xử lý chỉ là **lớp thứ hai**.
3. Đĩa đầy: cầm máu, giảm đầu vào, **ILM theo tuổi** (hot → warm → cold), sửa mapping; chỉ lọc theo label thì **Loki** rẻ hơn.

## 1. Luồng dữ liệu trông thế nào?

```text
app (stdout JSON) → Fluent Bit (DaemonSet) → Kafka → Logstash/Vector → Elasticsearch → Kibana
```

- **Schema chung** (ví dụ ECS): `service`, `env`, `level`, `traceId`, `@timestamp` giống nhau ở mọi service; không thì truy vấn chéo vô dụng và mapping bùng nổ.
- **Kafka** tách nguồn khỏi kho: ES chậm hay bảo trì thì log xếp hàng thay vì mất hoặc nghẽn node.
- **Multi-tenant**: index theo nhóm service hoặc data stream, quota theo team.

## 2. ES đầy đĩa, mỗi ngày thêm 2 TB: làm gì?

1. **Cầm máu**: xoá/đóng index cũ nhất, tạm giảm replica index nóng; ES chuyển index sang **read-only** khi vượt **flood-stage watermark (95%)**.
2. **Giảm đầu vào**: tìm service/logger ồn nhất (aggregation theo `service`), tắt DEBUG, sampling log thành công, bỏ trường thừa; thường **20% nguồn tạo 80% dung lượng**.
3. **ILM**: rollover theo kích thước (~50 GB/shard), **hot → warm → cold/frozen** (snapshot lên S3), xoá sau 7–30 ngày tuỳ loại; log audit giữ lâu hơn ở kho rẻ.
4. **Mapping**: tắt index cho trường không cần tìm, tránh dynamic mapping cho trường tự do, shard không quá nhỏ.

## 3. Khi nào chọn Loki thay ES?

- Loki **chỉ index label**, nội dung lưu object storage → **rẻ hơn nhiều**.
- Hợp khi chủ yếu **grep theo service và thời gian**, không cần full-text search phức tạp.

## Câu hỏi nối tiếp

- **Hỏi gì trước khi thiết kế?** Retention, độ trễ chấp nhận (giây hay phút), ngân sách, ai truy vấn.
- **Dùng log để alert số lỗi?** Nên dùng metric: rẻ và nhanh hơn.
- **Vì sao không SSH vào máy rồi `grep`?** Hàng chục service, mỗi cái nhiều replica; pod chết là log trong container mất theo; một request rải log qua nhiều service.
- **Bẫy:** "Giữ mọi log ở hot tier cho chắc." Phần lớn log không bao giờ được đọc sau vài ngày.

::::deep[Vì sao shard quá nhỏ cũng hại và che PII ở đâu]
Mỗi shard tốn bộ nhớ heap và tài nguyên quản lý ở master; hàng chục nghìn shard nhỏ (index theo ngày × nhiều service × ít dữ liệu) làm **chậm cả cluster** dù dung lượng không lớn. Rollover theo kích thước giữ shard ở tầm vài chục GB. Che PII ở tầng xử lý chỉ là **lớp phòng thủ thứ hai**; lớp đầu tiên là ứng dụng không ghi PII ngay từ đầu.
::::

::::deep[Bốn quy tắc ở phía ứng dụng để log tập trung có giá trị]
1. **JSON có cấu trúc**: field rời (`user_id`, `amount`) thay vì nối chuỗi. Spring Boot 3.4+ có sẵn `logging.structured.format.console=ecs` (hoặc `logstash`), không cần thêm encoder.
2. **`traceId` trong mọi dòng log**: Micrometer Tracing đặt vào MDC. Không có nó, kho log chỉ là "đống log to hơn".
3. **Thời gian UTC, ISO 8601**: log nhiều vùng mà dùng giờ địa phương thì ghép sự kiện rất dễ sai.
4. **Tên field ổn định**: không sinh key động kiểu `request_8f3a` vì mỗi key mới thành một field trong mapping, cluster phình và chậm dần.

Thêm: dùng appender bất đồng bộ khi log nhiều, và không ghi password, token, số thẻ ngay từ code.
::::
