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

VU là người dùng ảo, lặp lại việc gọi API. `stages` tăng tải dần, `thresholds` đánh fail khi p95 hay tỉ lệ lỗi vượt ngưỡng. Lúc chạy, xem CloudWatch của ALB, EC2, RDS.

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

## 1. Viết script k6 với `stages` và `thresholds`

Script dưới đây đi từ 0 lên 100 VU trong hai phút, giữ mười phút, rồi hạ trong một phút. Tăng từ từ thì thấy được p95 bắt đầu xấu ở mức tải nào.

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

Ngưỡng là p95 dưới 300 ms và lỗi dưới 1%. Vượt thì `k6 run load.js` thoát mã khác 0, CI đỏ.

## 2. Tìm lớp đang nghẽn bằng metric CloudWatch

k6 chỉ biết API chậm. Chậm ở đâu thì xem ba lớp này cạnh nhau:

| Lớp | Metric | Dấu hiệu |
|---|---|---|
| ALB | `TargetResponseTime`, `HTTPCode_Target_5XX_Count` | khớp với p95 của k6 không |
| EC2 | `CPUUtilization`, `CPUCreditBalance` (t3) | CPU 90%, credit cạn |
| RDS | `CPUUtilization`, `DatabaseConnections` | connection chạm giới hạn pool |

Máy t3 chế độ `standard` hết credit thì bị ghìm ở mức nền, nên CPU báo 20% mà API vẫn chậm. RAM của EC2 không có sẵn, phải cài CloudWatch agent hoặc lấy từ Micrometer.

## 3. Chạy k6 trên máy riêng

k6 cũng tốn CPU, chạy chung máy với app thì số đo lẫn vào nhau. Để nó ở máy riêng và theo dõi CPU máy đó. Chạy test vào staging cùng loại máy, cùng cấu hình DB với production. Cách chọn loại test xem [load, stress, soak](https://steelreed.com/interview/testing/load-stress-soak-test-types/).

## Câu hỏi nối tiếp

- **`sleep(1)` để làm gì?** Giả lúc người thật nghỉ giữa hai thao tác. API trả trong 50 ms mà bỏ `sleep` thì mỗi VU gọi 20 lần mỗi giây.
- **Muốn đúng số request mỗi giây?** Dùng executor `constant-arrival-rate` thay cho stages theo VU.
- **Bẫy:** Test 15 phút trên t3 thấy ổn rồi yên tâm. Production chạy cả ngày có thể hết credit: `standard` thì chậm, `unlimited` thì tốn thêm tiền.
