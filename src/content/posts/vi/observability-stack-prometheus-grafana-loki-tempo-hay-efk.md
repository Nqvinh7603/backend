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

p99 của `/checkout` tăng vọt lúc 21 giờ và cảnh báo bắn đúng như đã cài. Nhìn dashboard là thấy độ trễ leo từ lúc nào. Nhưng để biết request nào chậm và chậm ở đâu thì người trực phải SSH vào từng server, grep từng file log, mất một giờ.

Team này đã có số liệu (metric), tức là biết có chuyện và biết từ mấy giờ. Họ chưa có hai thứ còn lại. Log kể chuyện gì xảy ra trong một request cụ thể. Trace cho biết request đó đi qua những service nào, dừng lâu ở đâu. Mỗi loại cần một chỗ chứa riêng, và nên dựng lần lượt.

## Số liệu và cảnh báo trước

Phần này ít ai cãi nhau. Prometheus định kỳ tới lấy số từ `/actuator/prometheus` của app, Grafana vẽ, Alertmanager gộp các cảnh báo rồi gửi cho người trực.

Có hai chỗ nên làm đúng từ ngày đầu. Đừng gắn `user_id` hay URL đầy đủ làm nhãn (label), vì mỗi giá trị khác nhau đẻ ra một chuỗi số riêng và Prometheus ngốn RAM rất nhanh. Còn cảnh báo thì đặt theo thứ khách cảm nhận được, như tỉ lệ lỗi 5xx và p99, kèm `runbook_url` để người bị gọi dậy biết mở gì ra trước. Khi số cảnh báo nhiều lên, bạn sẽ cần tới [route, group và inhibit của Alertmanager](https://steelreed.com/interview/devops/alertmanager-routing-grouping-inhibition/).

Mới dựng được tới đây đã hơn hẳn có đủ ba món mà không ai được báo.

## Log là chỗ tốn tiền

Log chiếm phần lớn dung lượng và chi phí. Hai lựa chọn hay gặp là Loki và EFK, viết tắt của Elasticsearch, Fluent Bit và Kibana.

Loki chỉ đánh index vài nhãn như `app`, `namespace`, `level`, còn nội dung log nén lại rồi đẩy lên S3 hoặc kho tương tự. Vì vậy nó rẻ, và một binary là chạy được. Đổi lại, tìm một chữ hiếm trong 30 ngày log thì chậm, vì nó phải quét. Elasticsearch đánh index cả nội dung nên tìm gì cũng nhanh, thống kê theo trường nào cũng được. Cái giá là đĩa SSD, heap JVM, shard, chính sách xoá log cũ, những lần nâng cấp, và một người thật sự biết nuôi nó.

Hãy nhớ lại lần gần nhất bạn mở log. Nếu câu bạn gõ là "lỗi của `order-api` trong 15 phút qua" thì chọn Loki. Nếu công việc hằng ngày là "tìm mọi request có mã đơn `ORD-123` trong ba tuần, nhóm theo khách hàng", hay bên bảo mật cần lục log để kiểm toán, thì EFK mới đáng tiền.

Chọn Loki thì dùng Grafana Alloy để gom log. Nhiều bài hướng dẫn cũ vẫn chỉ cài Promtail, bản đó đã hết hỗ trợ từ tháng 3/2026. Muốn đi sâu hơn thì có [nhãn trong Loki](https://steelreed.com/interview/devops/loki-promtail-labels-logql-vs-elasticsearch/) và [EFK trên Kubernetes](https://steelreed.com/interview/devops/efk-kubernetes-fluent-bit-multiline-backpressure/).

## Gắn traceId, rồi mới thêm Tempo

Gom log về một chỗ rồi, việc kế tiếp chưa cần cài thêm gì: cho mọi dòng log mang theo `traceId`. Micrometer Tracing hoặc OpenTelemetry đặt sẵn mã này vào MDC, bạn chỉ cần in nó ra trong log JSON. Từ đó cầm một mã là lọc được mọi dòng của đúng một request. Mã này để trong nội dung log, đừng đưa nó lên làm nhãn của Loki.

Khi request đi qua nhiều service và bạn hay phải hỏi "chậm ở khúc nào", thêm Tempo. Nó cũng để dữ liệu trên object storage và không có index đầy đủ nên giữ nhiều trace vẫn rẻ.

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

Thứ đáng công nhất là các đường nối trong Grafana. Exemplar gắn traceId vào điểm trên biểu đồ, bấm vào đỉnh p99 là mở được trace chậm; Prometheus cần bật cờ `--enable-feature=exemplar-storage` mới giữ được chúng. Từ trace bấm tiếp sang log của đúng request đó. Một giờ grep ở đầu bài còn lại vài cú bấm. Cách cấu hình từng đường có ở [Tempo và exemplar](https://steelreed.com/interview/devops/tempo-traces-exemplars-metrics-to-logs/).

## Dừng ở đâu là vừa

Một VPS hoặc cụm nhỏ với dưới năm service thì Prometheus, Grafana, Alertmanager và Loki là đủ, chưa cần trace. Lên tới khoảng năm tới ba mươi service trên Kubernetes thì thêm Tempo và OpenTelemetry Collector, giữ log 14 tới 30 ngày. Khi có yêu cầu kiểm toán, chuyển phần log cần tìm sâu sang EFK hoặc OpenSearch, số liệu vẫn để ở Prometheus.

Không có ai để nuôi mấy thứ này thì thuê Grafana Cloud, Elastic Cloud hoặc dịch vụ của cloud bạn đang dùng. Họ tính tiền theo GB log, nên đo trước xem mỗi ngày app ghi ra bao nhiêu.

## Bài tập

### Bài 1: Chọn kho log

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
