---
title: "Thiết kế hệ thống log tập trung cho hàng trăm microservice thế nào, và xử lý khi Elasticsearch đầy?"
level: senior
access: pro
order: 530
subtopic: observability
tags: [logging, elk, observability, architecture]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, traceid-mdc-request-logging, logs-metrics-traces-incident-debug]
---

## Trả lời ngắn

Ứng dụng ghi **JSON ra stdout**; agent nhẹ (**Fluent Bit**, Vector) chạy DaemonSet đọc log container, gắn metadata Kubernetes, đẩy vào **buffer bền (Kafka)** để chịu đột biến; tầng xử lý (Logstash, Vector) lọc, **che dữ liệu nhạy cảm**, rồi ghi vào kho (**Elasticsearch/OpenSearch** hoặc **Loki**), xem bằng Kibana/Grafana. Chi phí kiểm soát bằng **schema thống nhất**, **phân tầng lưu trữ theo tuổi** và retention theo loại log.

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

## Tóm tắt

- JSON stdout → agent DaemonSet → Kafka → xử lý → kho → UI.
- Schema chung cho mọi service.
- Đầy đĩa: cầm máu, giảm đầu vào, ILM theo tuổi, sửa mapping.
- Loki rẻ hơn khi chỉ cần lọc theo label.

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
