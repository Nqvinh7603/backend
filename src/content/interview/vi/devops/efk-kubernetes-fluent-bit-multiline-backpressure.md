---
title: "Dựng EFK trên Kubernetes: Fluent Bit, Fluentd hay Logstash? Gom stack trace Java nhiều dòng và xử lý khi Elasticsearch chậm thế nào?"
level: senior
order: 760
subtopic: observability
access: pro
tags: [efk, fluent-bit, elasticsearch, kibana, kubernetes, logging]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, logging-tap-trung-elk-va-structured-log]
related: [centralized-logging-elk-architecture, loki-promtail-labels-logql-vs-elasticsearch, logging-levels-stdout-structured, log-disk-full-journald-logrotate-docker]
quiz:
  question: "Elasticsearch chậm 20 phút. Fluent Bit để buffer trong RAM với `Mem_Buf_Limit 5MB`. Chuyện gì xảy ra với log?"
  options:
    - "Fluent Bit tự chuyển sang ghi vào Kafka"
    - "Không mất gì vì Kubernetes giữ log container vĩnh viễn"
    - "Input bị tạm dừng; nếu file log bị xoay vòng trong lúc đó thì phần chưa đọc có thể mất"
    - "Elasticsearch từ chối kết nối nên log dồn lại trong app"
  answer: 2
  why: "Chạm Mem_Buf_Limit thì input tail tạm dừng. Kubelet xoay file log container (mặc định 10MB) nên phần chưa đọc có thể mất. Dùng `storage.type filesystem` để đệm ra đĩa."
  wrong:
    - "Fluent Bit chỉ ghi tới output đã cấu hình, không tự đổi sang hệ thống khác khi đích chậm."
    - "Kubelet xoay vòng file log theo kích thước và chỉ giữ vài file; file cũ bị xoá."
    - "App chỉ ghi ra stdout và không biết Elasticsearch tồn tại. Log nằm ở file trên node, nghẽn là ở Fluent Bit."
---

## Trả lời ngắn

Fluent Bit chạy DaemonSet, đọc log container trên mỗi node, gắn metadata pod rồi đẩy vào Elasticsearch, xem bằng Kibana.

| Agent | Viết bằng | RAM | Dùng khi |
|---|---|---|---|
| Fluent Bit | C | vài chục MB | thu log trên mọi node |
| Fluentd | Ruby | vài trăm MB | tầng gom ở giữa, nhiều plugin |
| Logstash | JVM | cỡ GB | biến đổi phức tạp, đã dùng hệ Elastic |

**3 ý phải nói:**

1. Fluent Bit ở node, xử lý nặng ở tầng giữa.
2. App ghi JSON một dòng là gọn nhất.
3. Buffer ra đĩa, có giới hạn, theo dõi retry.

## 1. Đệm log ra đĩa khi Elasticsearch chậm

Tải tăng vọt, app ghi log dồn dập, Elasticsearch quá tải và trả `429`. Fluent Bit giữ log chưa gửi được trong RAM, chạm `Mem_Buf_Limit` thì ngừng đọc file. App vẫn ghi tiếp, kubelet thấy file đủ 10 MB thì xoay vòng rồi xoá dần file cũ. Dòng nào chưa kịp đọc là mất.

Cách chữa là đệm ra đĩa bằng `storage.type filesystem`, đặt trần dung lượng để khỏi đầy node, và cảnh báo khi retry thất bại. Muốn chịu được Elasticsearch chết hàng giờ thì đặt Kafka ở giữa.

## 2. Gom stack trace nhiều dòng thành một bản ghi

Đọc từng dòng thì mỗi dòng `at com.shop…` thành một bản ghi, rất khó tìm trong Kibana. Ở dưới, parser `cri` ghép lại dòng bị container runtime cắt, còn filter `multiline` với parser `java` gom cả stack trace.

```ini
[SERVICE]
    storage.path      /var/fluent-bit/state
[INPUT]
    Name              tail
    Path              /var/log/containers/*.log
    Tag               kube.*
    multiline.parser  cri
    storage.type      filesystem
[FILTER]
    Name              multiline
    Match             kube.*
    multiline.key_content log
    multiline.parser  java
[FILTER]
    Name              kubernetes
    Match             kube.*
[OUTPUT]
    Name              es
    Match             kube.*
    Host              elasticsearch
    Suppress_Type_Name On
    Retry_Limit       10
    storage.total_limit_size 5G
```

App tự viết thì khỏi cần gom: Spring Boot 3.4+ đặt `logging.structured.format.console=ecs` là mỗi log, kể cả stack trace, thành một dòng JSON.

## Câu hỏi nối tiếp

- **Index thiết kế sao?** Data stream + ILM: xoá sau 14–30 ngày; tránh mỗi app một index nhỏ vì quá nhiều shard.
- **Theo dõi gì?** Metric `fluentbit_output_retries_failed_total` và lỗi `429` từ Elasticsearch.
- **Bẫy:** Đệm ra đĩa vẫn có thể mất log. Quá 10 lần retry hoặc đầy 5 GB là Fluent Bit bỏ bớt dữ liệu, nên phải có cảnh báo. Xem [log tập trung cho hàng trăm service](https://steelreed.com/interview/devops/centralized-logging-elk-architecture/).
