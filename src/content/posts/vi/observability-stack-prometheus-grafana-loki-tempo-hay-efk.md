---
title: "Chọn stack giám sát cho team nhỏ: Prometheus, Grafana, Loki, Tempo hay EFK"
description: "Có cảnh báo mà mất một giờ mới tìm ra request chậm thì thiếu gì? Bài đi theo thứ tự nên dựng: số liệu và cảnh báo với Prometheus, log với Loki hay EFK, rồi Tempo cho trace, kèm mốc để biết khi nào nên thêm món tiếp theo."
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
Số liệu và cảnh báo thì cứ chọn Prometheus, Grafana và Alertmanager, gần như không phải nghĩ. Log mới là chỗ phải cân nhắc: Loki rẻ và nhẹ, EFK tìm chữ tốt hơn nhưng tốn người nuôi. Trace để sau cùng, và ba thứ chỉ thật sự có ích khi nối được với nhau bằng traceId.
:::

p99 của `/checkout` tăng vọt lúc 21 giờ và cảnh báo được gửi đúng như đã cài. Nhưng để biết request nào chậm và chậm ở đâu, người trực phải SSH vào từng server, grep từng file log, mất một giờ. Team này đã có metric để biết lỗi bắt đầu lúc nào. Họ thiếu log tập trung, cho biết chuyện gì xảy ra trong một request, và trace, cho biết request đó dừng lâu ở service nào.

## Đo metric và cảnh báo với Prometheus, Alertmanager

**Dựng metric và cảnh báo trước tiên. Có hai thứ này vẫn tốt hơn có đủ cả ba mà không ai nhận được cảnh báo.**

| Công cụ | Việc |
| --- | --- |
| Prometheus | Định kỳ lấy số liệu từ `/actuator/prometheus` |
| Grafana | Vẽ biểu đồ |
| Alertmanager | Gộp cảnh báo rồi gửi cho người trực |

- Đừng dùng `user_id` hay URL đầy đủ làm nhãn (label). Mỗi giá trị tạo một chuỗi số liệu riêng, RAM tăng rất nhanh.
- Cảnh báo theo thứ khách cảm nhận được, như tỉ lệ 5xx và p99, kèm `runbook_url` để người trực biết làm gì trước.
- Cảnh báo nhiều lên thì cần [route, group và inhibit](https://steelreed.com/interview/devops/alertmanager-routing-grouping-inhibition/).

## Chọn Loki hay EFK để lưu log

**Loki rẻ và nhẹ vì chỉ đánh index vài nhãn. EFK tìm chữ nhanh hơn nhưng cần người biết vận hành.**

EFK là Elasticsearch, Fluent Bit và Kibana. Log chiếm phần lớn dung lượng và chi phí, nên hãy chọn theo câu bạn hay tìm.

| | Loki | EFK |
| --- | --- | --- |
| Đánh index | Vài nhãn như `app`, `level` | Cả nội dung |
| Lưu ở | S3 hoặc kho tương tự, đã nén | SSD |
| Tìm chữ hiếm trong 30 ngày | Chậm, phải quét | Nhanh |
| Vận hành | Một binary | Heap JVM, shard, xoá log cũ, nâng cấp |
| Hợp với | "Lỗi của `order-api` trong 15 phút qua" | "Mọi request có mã `ORD-123` trong ba tuần, nhóm theo khách", kiểm toán |

Gom log cho Loki bằng Grafana Alloy, vì Promtail đã hết hỗ trợ từ tháng 3/2026. Đọc thêm: [nhãn trong Loki](https://steelreed.com/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/), [EFK trên Kubernetes](https://steelreed.com/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/).

## Gắn traceId vào log và lưu trace với Tempo

**Log nào cũng mang `traceId` thì từ một điểm trên biểu đồ, bạn mở được trace rồi log của đúng request đó.**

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

1. In `traceId` ra log JSON. Micrometer Tracing hoặc OpenTelemetry đã đặt sẵn nó vào MDC. Để nó trong nội dung log, đừng làm nhãn của Loki.
2. Request qua nhiều service và bạn hay phải tìm service nào chậm thì thêm Tempo. Nó lưu trên object storage, không có index đầy đủ nên rẻ.
3. Bật exemplar, thứ gắn traceId vào điểm trên biểu đồ. Prometheus cần cờ `--enable-feature=exemplar-storage`.

Nhờ các liên kết này, việc mất một giờ ở đầu bài chỉ còn vài lần bấm. Cách cấu hình ở [Tempo và exemplar](https://steelreed.com/interview/devops/tempo-traces-exemplars-metrics-to-logs/).

## Chọn công cụ giám sát theo số service

**Dưới năm service thì chưa cần trace. Thêm công cụ khi số service hoặc yêu cầu kiểm toán đòi hỏi.**

| Quy mô | Nên có |
| --- | --- |
| Một VPS hoặc cụm nhỏ, dưới năm service | Prometheus, Grafana, Alertmanager, Loki |
| Khoảng năm tới ba mươi service trên Kubernetes | Thêm Tempo và OpenTelemetry Collector, giữ log 14 tới 30 ngày |
| Có yêu cầu kiểm toán | Chuyển log cần tìm sâu sang EFK hoặc OpenSearch |
| Không có người vận hành | Thuê Grafana Cloud, Elastic Cloud hoặc dịch vụ của cloud đang dùng |

Dịch vụ thuê tính tiền theo GB log, nên đo trước mỗi ngày app ghi ra bao nhiêu.

## Bài tập

### Bài 1: Chọn Loki hay EFK cho team 4 người

Team 4 người, 8 service Spring Boot trên một cụm Kubernetes nhỏ, khoảng 20GB log mỗi ngày. Họ chủ yếu mở log theo từng service khi có lỗi. Chọn Loki hay EFK, giữ log bao lâu?

::::deep[Lời giải Bài 1]
Chọn Loki, lưu trên object storage, giữ khoảng 14 ngày. Team này đọc log theo service và khoảng thời gian, đúng kiểu Loki làm tốt. Với 20GB mỗi ngày, EFK cần vài node Elasticsearch có SSD và một người lo shard, xoá log cũ, nâng cấp, mà team chỉ có bốn người.

Nhãn chỉ gồm `namespace`, `app`, `level`; `traceId` nằm trong log JSON. Sau này có yêu cầu kiểm toán thì đưa riêng phần log đó sang EFK.
::::

Người phỏng vấn hay hỏi tiếp chuyện [gom log cho hàng trăm service](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/), cũng là bài toán này ở cỡ lớn hơn.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| observability | /əbˌzɜːvəˈbɪləti/ | khả năng nhìn vào hệ thống qua metric, log, trace | "Observability lets us answer new questions without shipping code." |
| cardinality | /ˌkɑːdɪˈnæləti/ | số giá trị khác nhau của một label | "High-cardinality labels blow up Prometheus and Loki." |
| retention | /rɪˈtenʃn/ | thời gian giữ dữ liệu | "We keep logs for 14 days and metrics for 30." |
| exemplar | /ɪɡˈzemplɑː/ | mẫu traceId gắn vào metric | "Exemplars take us from a latency spike to the slow trace." |
| full-text search | /fʊl tekst sɜːtʃ/ | tìm theo nội dung chữ | "We picked EFK because security needs full-text search." |
