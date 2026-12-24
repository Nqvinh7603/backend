---
title: "Grafana Tempo lưu trace rẻ thế nào? Làm sao nhảy từ metric sang trace rồi sang log trong Grafana?"
level: senior
order: 770
subtopic: observability
access: pro_only
tags: [tempo, tracing, grafana, exemplars, observability]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, distributed-tracing-opentelemetry]
related: [distributed-tracing-trace-span-propagation, loki-promtail-labels-logql-vs-elasticsearch, logs-metrics-traces-incident-debug, opentelemetry-sampling-and-async-propagation]
quiz:
  question: "Dashboard Grafana thấy p99 của `/checkout` vọt lên 3 giây. Muốn bấm thẳng vào một request chậm cụ thể để xem trace. Cần bật gì?"
  options:
    - "Thêm label `trace_id` vào metric `http_server_requests`"
    - "Exemplar: histogram lưu kèm traceId mẫu, Grafana hiện thành chấm bấm được sang Tempo"
    - "Tăng retention của Prometheus lên 1 năm"
    - "Ghi mọi trace vào Elasticsearch để tìm theo thời gian"
  answer: 1
  why: "Exemplar gắn một traceId mẫu vào histogram mà không tạo series mới. Label `trace_id` trên metric làm cardinality bùng nổ, Prometheus sập."
  wrong:
    - "Mỗi request một `trace_id` thì mỗi request thành một time series mới; cardinality nổ và Prometheus hết RAM."
    - "Retention chỉ giữ metric lâu hơn; metric vẫn là số gộp, không chỉ ra request cụ thể nào."
    - "Tìm theo thời gian ra hàng nghìn trace mà không biết cái nào ứng với điểm p99; lưu mọi trace vào Elasticsearch cũng rất tốn."
---

## Trả lời ngắn

**Tempo** để span nén trên **object storage**, không index đầy đủ: tra theo **traceId**, TraceQL thì quét block. Giữ nhiều trace vẫn rẻ. Giá trị thật là **nối ba tín hiệu** trong Grafana.

```mermaid
flowchart LR
  M["p99 vọt<br/>Prometheus"] -->|"exemplar"| T["Trace chậm<br/>Tempo"]
  T -->|"trace to logs"| L["Log của request<br/>Loki"]
  L -->|"derived field"| T
```

**3 ý phải nói:**

1. Tempo rẻ: object storage, không index đầy đủ.
2. Exemplar nối metric sang trace.
3. Mọi log phải có traceId.

## 1. Tình huống: bấm sang log thì trống

- **Triệu chứng:** từ exemplar mở được trace chậm, nhưng nút "Logs for this span" ra trống.
- **Nguyên nhân:** log ghi trường `trace_id`, còn truy vấn và regex derived field tìm `traceId`. Hoặc log trong thread `@Async` mất traceId vì MDC không được chuyển sang.
- **Sửa:** thống nhất một tên trường; truyền context qua executor (Micrometer context propagation).
- **Nói khi phỏng vấn:** "Đường nối chỉ chạy khi mọi tín hiệu dùng chung một traceId."

## 2. Cấu hình các đường nối

| Đường nối | Cấu hình |
|---|---|
| metric → trace | app xuất exemplar, Prometheus chạy `--enable-feature=exemplar-storage` |
| trace → log | datasource Tempo bật trace to logs, trỏ tới Loki |
| log → trace | datasource Loki thêm derived field |
| trace → metric | Tempo metrics-generator sinh RED metric từ span |

```yaml
# provisioning datasource Loki
jsonData:
  derivedFields:
    - name: traceId
      matcherRegex: '"traceId":"(\w+)"'
      datasourceUid: tempo
      url: "$${__value.raw}"
```

## Câu hỏi nối tiếp

- **Không biết traceId thì tìm sao?** TraceQL: `{ resource.service.name = "checkout" && duration > 2s && status = error }`.
- **Trace quá nhiều?** Tail sampling ở OpenTelemetry Collector: giữ trace lỗi và chậm, lấy mẫu phần còn lại.
- **Bẫy:** gắn `trace_id` làm label metric hoặc label Loki: cardinality nổ. Xem [log, metric, trace khi gỡ sự cố](https://steelreed.com/interview/devops/logs-metrics-traces-incident-debug/).
