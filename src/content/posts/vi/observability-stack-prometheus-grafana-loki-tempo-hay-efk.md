---
title: "Observability stack thực chiến: Prometheus + Grafana + Loki + Tempo hay EFK, chọn thế nào"
description: "Team nhỏ và vừa nên dựng giám sát bằng gì: metric với Prometheus, Grafana, Alertmanager; log với Loki hay EFK (Elasticsearch, Fluent Bit, Kibana); trace với Tempo. Bảng so sánh chi phí, công sức vận hành, khả năng tìm kiếm, và thứ tự dựng từng bước."
date: 2026-12-16
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "si:grafana"
tags: [observability, prometheus, grafana, loki, tempo, efk, elasticsearch]
---

:::summary
```mermaid
flowchart LR
  A["App: metric, log JSON,<br/>trace OpenTelemetry"] --> P["Prometheus<br/>metric"]
  A --> L["Loki hoặc EFK<br/>log"]
  A --> T["Tempo<br/>trace"]
  P --> G["Grafana: một màn hình,<br/>nhảy qua lại bằng traceId"]
  L --> G
  T --> G
  P --> AM["Alertmanager<br/>báo người trực"]
```

- **Metric** gần như ai cũng chọn **Prometheus + Grafana + Alertmanager**.
- **Log** là chỗ phải chọn: **Loki** rẻ và nhẹ, **EFK** tìm full-text mạnh nhưng nặng.
- **Trace** dùng **Tempo** nếu đã ở hệ Grafana; nối metric, log, trace bằng **traceId**.
- Team nhỏ: dựng theo thứ tự metric → cảnh báo → log → trace.

**Đọc tiếp nếu:** bạn sắp dựng giám sát cho vài service, hoặc phỏng vấn DevOps hỏi "vì sao chọn stack này".
:::

## 1. Ba tín hiệu, ba câu hỏi

Mỗi tín hiệu trả lời một câu hỏi khác nhau khi có sự cố:

- **Metric**: có chuyện gì không, từ lúc nào? (tỉ lệ lỗi, p99, CPU)
- **Log**: chuyện gì xảy ra ở request đó? (lỗi, tham số, stack trace)
- **Trace**: request chậm ở service nào, bước nào?

Stack tốt là stack cho bạn **đi từ metric sang trace sang log trong vài cú bấm**, không phải stack có nhiều công cụ nhất.

## 2. Metric: ít tranh cãi

**Prometheus** kéo metric từ `/actuator/prometheus`, **Grafana** vẽ dashboard, **Alertmanager** gộp và gửi cảnh báo. Đây gần như mặc định cho Kubernetes và cả VPS.

Hai việc cần làm đúng ngay từ đầu:

- Giữ label ít giá trị (không `user_id`, không URL đầy đủ), nếu không Prometheus phình RAM.
- Cảnh báo theo triệu chứng người dùng thấy (lỗi 5xx, p99, SLO), có `runbook_url`.

Đọc thêm: [Alertmanager route, group, inhibit](https://steelreed.com/interview/devops/alertmanager-routing-grouping-inhibition/) · [silence và Karma](https://steelreed.com/interview/devops/alertmanager-silences-karma-alert-fatigue/).

## 3. Log: Loki hay EFK

Đây là quyết định lớn nhất, vì log chiếm phần lớn dung lượng và chi phí. (Promtail, agent cũ của Loki, đã hết hỗ trợ từ 03/2026; dùng Grafana Alloy.)

| Tiêu chí | Loki + Grafana Alloy | EFK (Elasticsearch + Fluent Bit + Kibana) |
| --- | --- | --- |
| Cách index | chỉ label (app, namespace, level) | full-text mọi trường |
| Lưu ở đâu | object storage (S3, MinIO), rẻ | đĩa SSD của cluster ES |
| RAM, công sức vận hành | thấp, một binary chạy được | cao: shard, heap JVM, ILM, nâng cấp |
| Tìm chữ hiếm trong 30 ngày | chậm (quét) | nhanh |
| Phân tích, tổng hợp | cơ bản (LogQL ra metric) | mạnh (aggregation, Kibana Lens) |
| Hợp với | team nhỏ, đã dùng Grafana, lọc theo service và thời gian | cần tìm kiếm sâu, bảo mật, audit, log là dữ liệu cho team khác |

Một cách nghĩ đơn giản: nếu cách bạn đọc log hằng ngày là "lỗi của `order-api` 15 phút qua", **Loki đủ**. Nếu cần "tìm mọi request có mã đơn `ORD-123` trong 3 tuần, nhóm theo khách hàng", **EFK** đáng tiền hơn.

Chi tiết: [Loki và label cardinality](https://steelreed.com/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/) · [EFK trên Kubernetes](https://steelreed.com/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/).

## 4. Trace: Tempo

Tempo để dữ liệu ở object storage, không có index đầy đủ (tra theo **traceId**, TraceQL thì quét block), nên giữ nhiều trace vẫn rẻ. Giá trị thật nằm ở **đường nối**:

- **Exemplar**: từ điểm p99 trên dashboard, bấm sang trace chậm.
- **Trace to logs**: từ trace, mở log của đúng request đó trong Loki.
- **Derived field**: từ dòng log có `traceId`, mở trace.

Muốn nối được thì mọi log phải có `traceId` (OpenTelemetry hoặc Micrometer Tracing gắn vào MDC). Xem [Tempo và exemplar](https://steelreed.com/interview/devops/tempo-traces-exemplars-metrics-to-logs/).

## 5. Chọn theo cỡ team

| Tình huống | Gợi ý |
| --- | --- |
| 1–5 service, 1 VPS hoặc cluster nhỏ | Prometheus + Grafana + Alertmanager + Loki; trace để sau |
| 5–30 service trên Kubernetes | thêm Tempo, OpenTelemetry Collector, giữ log 14–30 ngày |
| Có yêu cầu audit, bảo mật, tìm kiếm sâu | metric vẫn Prometheus, log chuyển sang EFK hoặc OpenSearch |
| Không muốn tự vận hành | Grafana Cloud, Elastic Cloud hoặc dịch vụ của cloud; tính tiền theo GB log |

Thứ tự dựng cho team nhỏ: **metric → cảnh báo → log → trace**. Có cảnh báo tốt mà chưa có trace vẫn hơn có đủ ba mà không ai được báo.

## 6. Tình huống: có cảnh báo, không tìm ra nguyên nhân

Một tình huống hay gặp ở team mới dựng giám sát:

- **Triệu chứng:** cảnh báo p99 của `/checkout` bắn lúc 21h. Dashboard thấy rõ độ trễ tăng, nhưng mất một giờ tìm log trên từng server mới ra request chậm.
- **Nguyên nhân:** có metric nhưng log nằm rải rác, không có `traceId`; không có trace nên không biết chậm ở service nào.
- **Sửa:** gom log về Loki với label `app`, `namespace`; gắn `traceId` vào mọi dòng log; thêm Tempo và bật exemplar. Lần sau: bấm điểm p99 → trace chậm → log của đúng request đó.
- **Nói khi phỏng vấn:** "Metric báo có chuyện, trace chỉ ra chỗ, log giải thích vì sao. Ba thứ phải nối được với nhau bằng traceId."

## 7. Bài tập

### Bài 1: Chọn kho log

Team 4 người, 8 service Spring Boot trên một cluster Kubernetes nhỏ, khoảng 20GB log mỗi ngày, chủ yếu đọc log theo service khi có lỗi. Chọn Loki hay EFK, giữ log bao lâu?

::::deep[Lời giải Bài 1]
**Loki**, lưu trên object storage, giữ khoảng 14 ngày. Cách đọc log là lọc theo service và thời gian, đúng thế mạnh của Loki; 20GB/ngày với EFK cần vài node ES có SSD và người lo shard, ILM, nâng cấp. Label chỉ gồm `namespace`, `app`, `level`; `traceId` để trong log JSON. Khi nào có yêu cầu tìm kiếm sâu hay audit thì cân nhắc EFK cho riêng phần log đó.
::::

## Tóm tắt

- Metric: Prometheus + Grafana + Alertmanager gần như mặc định.
- Log: Loki rẻ, nhẹ, lọc theo label; EFK tìm full-text và phân tích mạnh nhưng nặng.
- Trace: Tempo rẻ vì không có index đầy đủ; nối metric, log, trace bằng exemplar và traceId.
- Team nhỏ dựng theo thứ tự metric → cảnh báo → log → trace.

Câu phỏng vấn liên quan: [Loki và LogQL](https://steelreed.com/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/) · [EFK trên Kubernetes](https://steelreed.com/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/) · [Tempo và exemplar](https://steelreed.com/interview/devops/tempo-traces-exemplars-metrics-to-logs/) · [silence và Karma](https://steelreed.com/interview/devops/alertmanager-silences-karma-alert-fatigue/) · [log tập trung cho hàng trăm service](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| observability | /əbˌzɜːvəˈbɪləti/ | khả năng nhìn vào hệ thống qua metric, log, trace | "Observability lets us answer new questions without shipping code." |
| cardinality | /ˌkɑːdɪˈnæləti/ | số giá trị khác nhau của một label | "High-cardinality labels blow up Prometheus and Loki." |
| retention | /rɪˈtenʃn/ | thời gian giữ dữ liệu | "We keep logs for 14 days and metrics for 30." |
| exemplar | /ɪɡˈzemplɑː/ | mẫu traceId gắn vào metric | "Exemplars take us from a latency spike to the slow trace." |
| full-text search | /fʊl tekst sɜːtʃ/ | tìm theo nội dung chữ | "We picked EFK because security needs full-text search." |
