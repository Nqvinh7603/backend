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

**HPA** (bộ tự co giãn pod) tính `ceil(số pod × hiện tại / mục tiêu)`, CPU theo **% request**. Scale lên nhanh; scale xuống chờ **5 phút** để khỏi dao động.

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

## 1. Chọn metric nào cho Spring Boot?

Giống mở thêm quầy thu ngân: nhìn độ dài hàng chờ chính xác hơn nhìn nhân viên có mệt không.

| Loại service | Metric | Lấy từ |
| --- | --- | --- |
| API thường | CPU 60–70% request | metrics-server |
| API chờ I/O (DB, API ngoài) | request/giây mỗi pod | Micrometer → Prometheus Adapter |
| Worker Kafka / SQS | lag, độ dài hàng đợi | KEDA |

Bộ nhớ JVM ít khi giảm sau GC, nên **không** scale theo memory.

## 2. Chống dao động thế nào?

Khai báo `behavior`; lệch dưới **10%** so với mục tiêu thì HPA bỏ qua (tolerance).

```yaml
behavior:
  scaleUp:   { stabilizationWindowSeconds: 0 }    # lên ngay
  scaleDown: { stabilizationWindowSeconds: 300,   # mặc định 5 phút
               policies: [{ type: Percent, value: 50, periodSeconds: 60 }] }
```

## 3. Vì sao HPA không cứu được đợt tăng đột ngột?

Metric trễ 15–30 giây, pod JVM mất thêm 20–60 giây mới ready. Giữ `minReplicas` đủ tải nền, và scale trước giờ cao điểm đã biết (flash sale) theo lịch.

## Câu hỏi nối tiếp

- **HPA và VPA cùng theo CPU được không?** Không; hai bên giành nhau đổi cùng một thứ.
- **Đặt `maxReplicas` theo gì?** Theo số kết nối database chịu được, không chỉ theo CPU.
- **Bẫy:** "HPA thêm pod là hết chậm." Nút cổ chai là database thì thêm pod chỉ làm DB quá tải nhanh hơn.
