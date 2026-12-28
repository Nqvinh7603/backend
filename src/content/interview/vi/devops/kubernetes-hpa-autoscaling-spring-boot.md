---
status: hidden
title: "HPA tính số pod thế nào? Spring Boot nên scale theo metric nào, và vì sao scale down chậm?"
level: mid
access: pro
order: 580
subtopic: kubernetes
tags: [kubernetes, hpa, autoscaling, spring-boot]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, prometheus-grafana-slo-alerting]
quiz:
  question: "HPA: 4 pod, mục tiêu CPU 60% của request, CPU trung bình đang 90%. HPA muốn bao nhiêu pod?"
  options:
    - "5 pod, vì HPA chỉ thêm một pod mỗi lần"
    - "8 pod, vì CPU vượt mục tiêu thì nhân đôi"
    - "6 pod, theo ceil(4 × 90 / 60)"
    - "4 pod, vì HPA chỉ scale khi CPU vượt 100%"
  answer: 2
  why: "HPA tính `ceil(số pod × hiện tại / mục tiêu)` = ceil(4 × 1,5) = 6. Không có quy tắc thêm một pod hay nhân đôi cố định, trừ khi bạn tự đặt `behavior`."
  wrong:
    - "HPA tính thẳng số pod cần theo tỉ lệ, không nhích từng pod một."
    - "Không có luật nhân đôi: tỉ lệ 90/60 là 1,5 lần, nên 4 pod thành 6."
    - "HPA so với mục tiêu 60%, không phải 100%. Đang 90% là đã vượt và phải scale."
---

## Trả lời ngắn

HPA (bộ tự co giãn pod) tính `ceil(số pod × hiện tại / mục tiêu)`, CPU theo phần trăm request. Scale lên ngay, scale xuống chờ 5 phút để số pod khỏi dao động.

```mermaid
flowchart TD
  M["metrics-server<br/>hoặc Prometheus Adapter"] --> H["HPA tính số pod"]
  H --> D["Deployment đổi replicas"]
  D --> P["Pod mới chờ ready"]
  P --> M
```

**3 ý phải nói:**

1. Thiếu request CPU thì HPA không chạy.
2. API: CPU hoặc request/giây mỗi pod.
3. Worker đọc queue: scale theo lag.

## 1. HPA tính số pod từ CPU

Có 4 pod, CPU 90%, mục tiêu 60%: 4 × 90 / 60 = 6, nên HPA đặt Deployment lên 6 pod. Lệch dưới 10% so với mục tiêu thì nó bỏ qua: CPU 63% vẫn giữ nguyên số pod.

90% ở đây là phần trăm của `requests.cpu`. Container không khai request thì HPA không có gì để chia.

## 2. Chọn metric theo loại service

Thread ngồi chờ DB gần như không tốn CPU, nên HPA theo CPU sẽ đứng yên. Chọn metric theo việc pod đang làm:

| Loại service | Metric | Lấy từ |
| --- | --- | --- |
| API thường | CPU 60–70% request | metrics-server |
| API chờ I/O (DB, API ngoài) | request/giây mỗi pod | Micrometer → Prometheus Adapter |
| Worker Kafka / SQS | lag, độ dài hàng đợi | KEDA |

Đừng scale theo memory: JVM ít khi trả RAM sau GC, pod đã thêm thì khó rút.

## 3. Thời gian chờ khi scale xuống

Tải tụt một phút rồi lên lại mà đã rút pod thì phải chờ pod mới. Vì thế HPA lấy số cao nhất trong 5 phút gần nhất. Chỉnh ở `behavior`:

```yaml
behavior:
  scaleUp:   { stabilizationWindowSeconds: 0 }    # lên ngay
  scaleDown: { stabilizationWindowSeconds: 300,   # mặc định 5 phút
               policies: [{ type: Percent, value: 50, periodSeconds: 60 }] }
```

## 4. Tăng pod trước giờ flash sale

Metric trễ 15 tới 30 giây, pod JVM mất thêm 20 tới 60 giây mới ready. Vậy là 35 tới 90 giây đầu chỉ có pod cũ chịu tải. Giữ `minReplicas` đủ tải nền, tăng pod trước giờ mở bán.

## Câu hỏi nối tiếp

- **HPA và VPA cùng theo CPU được không?** Không; VPA đổi request thì phép chia của HPA cũng đổi theo.
- **Đặt `maxReplicas` theo gì?** Theo số kết nối database chịu được.
- **Bẫy:** Database đang nghẽn mà HPA cứ thêm pod thì connection càng nhiều, DB quá tải càng nhanh.
