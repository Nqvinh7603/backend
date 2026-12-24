---
status: hidden
title: "Viết load test bằng k6 cho API trên AWS: VU, tăng tải dần, ngưỡng p95, và nhìn gì trên CloudWatch trong lúc chạy?"
level: mid
access: pro
order: 1370
subtopic: aws-ops
tags: [k6, load-test, aws, cloudwatch]
posts: [performance-test-load-stress-soak]
related: [load-stress-soak-test-types, aws-cloudwatch-logs-metrics-alarms, throughput-bottleneck-investigation]
quiz:
  question: "Load test trên EC2 t3.medium (credit mode `standard`): 15 phút đầu p95 ổn, sau đó p95 tăng gấp 5 dù tải không đổi và CPU chỉ báo ~20%. Xem metric nào trước?"
  options:
    - "`NetworkIn` của EC2, vì tải mạng luôn là nút thắt đầu tiên"
    - "`CPUCreditBalance`: hết credit ở chế độ standard thì CPU bị hạ xuống mức nền"
    - "`DiskReadOps`, vì JVM đọc đĩa nhiều hơn khi chạy lâu"
    - "Số object trong S3, vì k6 lưu kết quả lên S3"
  answer: 1
  why: "Máy T chạy bằng CPU credit; ở chế độ standard, hết credit thì CPU bị giới hạn ở mức nền (t3.medium: 20% mỗi vCPU) nên chậm dù tải như cũ. T3 mặc định là unlimited: không bị bóp nhưng tính thêm tiền."
  wrong:
    - "Mạng không phải lúc nào cũng nghẽn trước. Tải không đổi thì `NetworkIn` cũng không đổi, không giải thích được mốc 15 phút."
    - "JVM chạy lâu không tự đọc đĩa nhiều hơn. Dấu hiệu ở đây là CPU kẹt quanh mức nền 20%."
    - "k6 không tự ghi kết quả lên S3, và số object trong S3 không ảnh hưởng tới latency của API."
---

## Trả lời ngắn

**VU** (virtual user, người dùng ảo) là một vòng lặp gọi API. k6 dùng **stages** để **tăng tải dần**, **thresholds** để **fail** khi p95 hay lỗi vượt ngưỡng. Lúc chạy, xem **CloudWatch**: load balancer, máy, database.

```mermaid
flowchart TD
  K["k6: stages, thresholds"] --> L["ALB: TargetResponseTime, 5XX"]
  L --> E["EC2: CPU, CPUCreditBalance"]
  E --> R["RDS: CPU, DatabaseConnections"]
  R --> V["So với ngưỡng: đạt hay fail"]
```

**3 ý phải nói:**

1. Tăng dần, giữ, rồi giảm.
2. Vượt ngưỡng p95 là fail.
3. Xem ALB, EC2, RDS cùng lúc.

## 1. Script k6 trông thế nào?

Giống thử quán ăn: khách vào từ từ, đông dần, giữ đông một lúc, đo thời gian chờ món.

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';
export const options = {
  stages: [ { duration: '2m', target: 100 }, { duration: '10m', target: 100 }, { duration: '1m', target: 0 } ],
  thresholds: { http_req_duration: ['p(95)<300'], http_req_failed: ['rate<0.01'] },
};
export default function () {
  check(http.get('https://staging.example.com/api/products'), { 'status 200': (r) => r.status === 200 });
  sleep(1);   // thời gian nghĩ của người dùng
}
```

Chạy `k6 run load.js`; ngưỡng vượt thì lệnh thoát mã khác 0, CI biết là fail.

## 2. Xem gì trên CloudWatch?

| Lớp | Metric | Dấu hiệu |
|---|---|---|
| ALB | `TargetResponseTime`, `HTTPCode_Target_5XX_Count` | khớp với p95 của k6 không |
| EC2 | `CPUUtilization`, `CPUCreditBalance` (t3) | CPU 90%, credit cạn |
| RDS | `CPUUtilization`, `DatabaseConnections` | connection chạm giới hạn pool |

RAM của EC2 không có sẵn; cần CloudWatch agent hoặc metric từ app (Micrometer).

## 3. Chạy ở đâu?

- Môi trường **staging giống production** (cùng type máy, cùng cấu hình DB), không bắn vào production khi chưa báo.
- Máy chạy k6 đặt ngoài máy app, và theo dõi CPU của nó luôn.
- Loại test và cách đặt mục tiêu xem [load, stress, soak](https://steelreed.com/interview/testing/load-stress-soak-test-types/).

## Câu hỏi nối tiếp

- **`sleep(1)` để làm gì?** Mô phỏng người thật nghỉ giữa hai thao tác; bỏ nó thì 100 VU bắn nhiều request hơn hẳn người thật.
- **Muốn đúng số request mỗi giây?** Dùng executor `constant-arrival-rate` thay cho stages theo VU.
- **Bẫy:** test trên máy t3 15 phút thấy ổn, rồi production chạy cả ngày bị hết credit (standard thì chậm, unlimited thì tốn thêm tiền).
