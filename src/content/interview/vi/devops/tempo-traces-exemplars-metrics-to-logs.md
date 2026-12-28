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
  why: "Exemplar gắn một traceId mẫu vào histogram mà không tạo series mới. Label `trace_id` trên metric làm cardinality tăng quá lớn, Prometheus có thể sập."
  wrong:
    - "Mỗi request một `trace_id` thì mỗi request thành một time series mới; cardinality tăng quá lớn và Prometheus hết RAM."
    - "Retention chỉ giữ metric lâu hơn; metric vẫn là số gộp, không chỉ ra request cụ thể nào."
    - "Tìm theo thời gian ra hàng nghìn trace mà không biết cái nào ứng với điểm p99; lưu mọi trace vào Elasticsearch cũng rất tốn."
---

## Trả lời ngắn

Tempo để span nén trên object storage và tra theo traceId, nên giữ nhiều trace vẫn rẻ. Grafana dùng chính traceId đó để nối metric, trace và log.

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

## 1. Exemplar nối metric sang trace

p99 của `/checkout` vọt lên 3 giây, và trên biểu đồ có vài chấm nhỏ. Mỗi chấm là một exemplar: traceId của một request mẫu, histogram giữ kèm mà không tạo thêm series. Bấm vào, Grafana đem traceId hỏi Tempo và mở đúng trace chậm đó.

Tempo tìm theo traceId nên không cần index đầy đủ. Đổi lại, tìm theo điều kiện bằng TraceQL phải quét các block, chậm hơn tra thẳng traceId.

## 2. Vì sao mở trace mà không thấy log

Trace mở được nhưng nút "Logs for this span" không ra dòng nào. Hay gặp nhất là lệch tên: log ghi `trace_id`, còn truy vấn và regex tìm `traceId`. Chọn một tên rồi dùng ở mọi service.

Nếu chỉ thiếu log trong method `@Async` thì traceId đã rơi lúc đổi thread, vì MDC không tự đi theo. Dùng Micrometer context propagation cho executor.

## 3. Cấu hình liên kết metric, trace và log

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
- **Bẫy:** Đưa `trace_id` làm label của metric thì mỗi request tạo một series, Prometheus hết RAM; làm label của Loki cũng bị như vậy. Xem [log, metric, trace khi gỡ sự cố](https://steelreed.com/interview/devops/logs-metrics-traces-incident-debug/).
