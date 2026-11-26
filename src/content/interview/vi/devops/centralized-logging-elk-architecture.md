---
title: "Thiết kế hệ thống log tập trung cho hàng trăm microservice thế nào, và xử lý khi Elasticsearch đầy?"
level: senior
access: pro
order: 230
tags: [logging, elk, observability, architecture]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, traceid-mdc-request-logging, logs-metrics-traces-incident-debug]
---

## Trả lời ngắn

Ứng dụng ghi JSON ra stdout; agent nhẹ (Fluent Bit, Vector) chạy DaemonSet đọc log container, gắn metadata Kubernetes và đẩy vào một buffer bền (Kafka) để chịu được đột biến; tầng xử lý (Logstash, Vector) lọc, che dữ liệu nhạy cảm, rồi ghi vào kho (Elasticsearch/OpenSearch hoặc Loki), xem bằng Kibana/Grafana. Quản lý chi phí bằng schema thống nhất, phân tầng lưu trữ theo tuổi và retention theo loại log.

## Giải thích sâu

### Luồng dữ liệu

`app (stdout JSON) → Fluent Bit (DaemonSet) → Kafka → Logstash/Vector → Elasticsearch → Kibana`

- **Schema chung** (ví dụ ECS): `service`, `env`, `level`, `traceId`, `@timestamp` giống nhau ở mọi service, nếu không truy vấn chéo service vô dụng và mapping bùng nổ.
- **Kafka** tách nguồn với kho: ES chậm hay bảo trì thì log xếp hàng thay vì bị mất hoặc làm nghẽn node.
- **Multi-tenant:** index theo nhóm service hoặc data stream, quota theo team.

### Elasticsearch đầy đĩa, mỗi ngày thêm 2 TB

1. **Cầm máu:** xoá hoặc đóng index cũ nhất, giảm replica cho index nóng tạm thời; ES chuyển index sang read-only khi vượt flood-stage watermark (95%).
2. **Giảm đầu vào:** tìm service/logger ồn nhất (aggregation theo `service`), tắt DEBUG, sampling log thành công, bỏ trường thừa; thường 20% nguồn tạo 80% dung lượng.
3. **ILM:** rollover theo kích thước (~50 GB/shard), hot → warm → cold/frozen (snapshot lên S3), xoá sau 7–30 ngày tuỳ loại; log audit giữ lâu hơn ở kho rẻ.
4. **Mapping:** tắt index cho trường không cần tìm, tránh dynamic mapping cho trường tự do, shard không quá nhỏ (quá nhiều shard làm chậm cả cluster).
5. Cân nhắc Loki (chỉ index label, nội dung lưu object storage) khi chủ yếu grep theo service và thời gian, rẻ hơn nhiều.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: hỏi lại yêu cầu trước khi thiết kế — retention, độ trễ chấp nhận (vài giây hay vài phút), ngân sách, ai truy vấn.
- Log không thay được metric: đếm lỗi để alert nên dùng metric, rẻ và nhanh hơn.
- Che PII ở tầng xử lý như lớp phòng thủ thứ hai, sau ứng dụng.
- **Hiểu lầm thường gặp:** giữ mọi log ở hot tier "cho chắc"; phần lớn log không bao giờ được đọc sau vài ngày.
