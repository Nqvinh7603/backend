---
title: "Performance test: load, stress, spike, soak và coordinated omission"
description: "Phân biệt load, stress, spike, soak và capacity test; đặt mục tiêu từ SLO; mô hình tải open và closed, arrival rate, think time; coordinated omission đo bằng thí nghiệm JDK 21 (p99 2,6 ms thành 975 ms); throughput, percentile, USE/RED; script k6 và Gatling Java DSL; dữ liệu, warm-up, tìm bottleneck, báo cáo kết quả và khi nào dùng JMH."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [performance-testing, load-testing, k6, gatling, coordinated-omission, latency-percentile]
---

:::summary
```mermaid
flowchart LR
  SLO["SLO: 450 req/s, p99 < 300 ms"] --> M["Mô hình tải open"]
  M --> T["Load, stress, spike, soak"]
  T --> R["RED + USE: bão hoà đầu tiên"]
  M -.->|"closed model"| CO["Coordinated omission: p99 đẹp giả"]
```

- Load: tải dự kiến; stress: vượt tới khi gãy; spike: tăng vọt; soak: tải vừa nhiều giờ; capacity: mức tối đa đạt SLO.
- Mục tiêu bằng số từ SLO: "450 req/s, p99 < 300 ms, lỗi < 0,1%", test tự fail khi trượt.
- Người dùng đến theo **open model**; tool closed model (N user chờ response) tự giảm tải khi server chậm.
- Bẫy số 1: **coordinated omission**. Server đứng 1 s mỗi 5 s: đo kiểu closed ra p99 **2,6 ms**, đo đúng **975 ms**.
- Không trung bình p99 giữa các instance; RED cho service, USE cho tài nguyên.

**Đọc tiếp nếu:** load test của bạn luôn xanh mà production vẫn chậm lúc cao điểm.
:::

::::sheet
### Các loại test
Loại test chọn theo **câu hỏi** cần trả lời, không theo công cụ. Cùng một script, chỉ khác hình dạng tải theo thời gian.

| Loại | Câu hỏi | Bắt được |
| --- | --- | --- |
| Load | Tải dự kiến đạt SLO? | Performance regression |
| Stress, spike | Quá tải hay tăng vọt thì sao? | Gãy không êm, autoscale chậm |
| Soak | Chạy 4–24 giờ có xuống cấp? | Rò bộ nhớ, connection |
| Capacity | Tối đa bao nhiêu còn đạt SLO? | Điểm gãy |

### Mục tiêu từ SLO
Mục tiêu là một câu có số: **"p99 < 300 ms ở 450 req/s trong 30 phút, lỗi < 0,1%"**. Ghi ngưỡng vào script để pipeline tự fail.

- Tốc độ: peak thật × dự phòng, 300 × 1,5 = 450
- Hỗn hợp: 70% danh sách, 20% chi tiết, 10% đặt hàng
- Ngưỡng p95, p99 theo nhóm endpoint
- CPU < 70% ở peak để còn chỗ failover

### Open và closed model
**Closed**: N user chờ response mới gửi tiếp, server chậm thì tải tự giảm. **Open**: gửi theo tốc độ đến cố định, giống người dùng Internet thật.

```mermaid
flowchart TD
  A["Server chậm 0,1 s thành 2 s"] --> B{"Mô hình tải?"}
  B -->|closed, 100 user| C["91 xuống 33 req/s"]
  B -->|open| D["Vẫn 500 req/s"]
  C --> E["Che giấu quá tải"]
  D --> F["Lộ hàng đợi, timeout"]
```

### Coordinated omission
Công cụ chờ response **không gửi** trong lúc server đứng hình, nên bỏ sót đúng các request chờ lâu nhất. Sửa: tính latency từ lúc **lẽ ra phải gửi**.

| Server đứng 1 s mỗi 5 s | p99 |
| --- | --- |
| Closed, tính từ lúc gửi thật | 2,6 ms |
| Tính từ lúc lẽ ra gửi | 975 ms |

### Đo và tìm bottleneck
**RED** (Rate, Errors, Duration) cho service, **USE** (Utilization, Saturation, Errors) cho tài nguyên. Tăng tải từng bậc, tìm thứ bão hoà đầu tiên.

- CPU thấp, chờ `getConnection`: pool DB cạn
- Soak latency tăng dần: GC, rò bộ nhớ
- Nhiều thread `BLOCKED`: lock trong ứng dụng
- CPU trung bình thấp mà p99 cao: bị throttle

### Ghi nhớ
- Đọc percentile, không đọc trung bình.
- Gộp histogram rồi mới tính p99, không trung bình p99.
- Môi trường, dữ liệu cỡ production; bỏ vài phút warm-up.
- JMH đo một hàm; load test đo cả hệ thống.
### Điểm phỏng vấn
- Coordinated omission là gì? → Công cụ ngừng gửi khi server đứng, bỏ sót mẫu xấu.
- Open hay closed model? → Open cho traffic Internet, closed cho số client cố định.
- 800 req/s, CPU 40%? → Tìm saturation: pool, thread, lock, throttle.
### Lỗi thường gặp
- Dùng closed model cho API công khai: p99 đẹp, người dùng chờ cả giây.
- Bộ tạo tải là bottleneck: server rảnh, k6 báo `dropped_iterations`.
- Dữ liệu nhỏ, id cố định nằm gọn trong cache, cho số đẹp giả.
::::

## 1. Vấn đề

Load test 100 user ảo báo p99 3 ms, team ký duyệt. Ba tuần sau, mỗi lần GC dài 1 giây, người dùng chờ tới 1 giây. Công cụ chờ response rồi mới gửi tiếp, nên không bao giờ gửi đúng lúc server đứng hình.

## 2. Ý chính

Như kiểm tra cây cầu: **load** cho xe chạy giờ cao điểm, **stress** chất thêm tới khi nứt, **spike** đổ xe vào cùng lúc, **soak** chạy cả tuần xem có mỏi kim loại, **capacity** tìm mức tối đa còn an toàn. Stress tốt là **gãy êm**: trả 503 nhanh rồi hồi lại.

Mục tiêu đúng: "p99 < 300 ms ở 450 req/s (peak 300 × 1,5) trong 30 phút, lỗi < 0,1%", hỗn hợp request như production, ghi vào script để pipeline tự fail.

### 2.1 Open hay closed model?

**Closed**: N user ảo gửi, chờ response, nghỉ, gửi tiếp. Throughput = N / (phản hồi + think time): 100 user, think 1 s, response 0,1 s là ~91 req/s; response chậm thành 2 s thì còn 33 req/s. Công cụ **tự giảm tải** đúng lúc server yếu. **Open**: request đến theo lịch cố định, bất kể server, như người dùng Internet.

| Mô hình | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Open** (`constant-arrival-rate`, `injectOpen`) | API công khai, traffic Internet | client cố định, tự chờ nhau |
| **Closed** | số client cố định: worker, batch job | muốn biết hành vi khi quá tải |

### 2.2 Coordinated omission

Thí nghiệm JDK 21: server ~1 ms mỗi request, cứ 5 giây đứng 1 giây; 200 req/s trong 20 giây.

| Cách đo (ms) | avg | p99 | max |
| --- | --- | --- | --- |
| Closed, từ lúc gửi thật | 2,76 | **2,63** | 1.007 |
| Closed, từ lúc **lẽ ra** gửi | 147,6 | **974,7** | 1.007 |
| Open (virtual thread) | 106,8 | **956,9** | 1.011 |

Cách đầu chỉ ghi một mẫu chậm mỗi lần stall (~0,1% số mẫu). Sửa: tính latency từ thời điểm dự kiến, hoặc dùng open model.

## 3. Script mẫu (k6)

```javascript
import http from 'k6/http';

export const options = {
  scenarios: {
    peak: {
      executor: 'constant-arrival-rate',  // open model
      rate: 450, timeUnit: '1s', duration: '30m',
      preAllocatedVUs: 200, maxVUs: 1000, // thiếu VU thì iteration bị bỏ
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{name:listProducts}': ['p(95)<150', 'p(99)<300'],
    dropped_iterations: ['count<1'],      // tải mục tiêu thật sự đã được tạo ra
  },
};
export default function () {
  const page = Math.floor(Math.random() * 50);        // id ngẫu nhiên, không lặp một trang
  http.get(`${__ENV.BASE_URL}/products?page=${page}`, { tags: { name: 'listProducts' } });
}
```

Gatling (`injectOpen`) hợp team Java; JMeter mặc định closed model. Môi trường phải giống production: CPU limit, số pod, DB cỡ thật.

::::deep[Đo gì và tìm bottleneck]
- **RED** cho mỗi endpoint: Rate, Errors (kể cả timeout phía client), Duration. **USE** cho mỗi tài nguyên: Utilization, Saturation (việc đang chờ), Errors. Thời gian phản hồi ≈ thời gian phục vụ / (1 − utilization): 80% bận là gấp 5, 90% gấp 10.
- **Không trung bình p99** của 10 pod: gộp histogram rồi tính (`histogram_quantile` trên tổng bucket, Micrometer `publishPercentileHistogram`).
- **Định luật Little** L = λ × W: 400 req/s × 50 ms = 20 request đang xử lý; 200 thread luôn bận là số liệu mâu thuẫn.
- **Bottleneck**: CPU thấp mà thread chờ `getConnection` là pool DB cạn; soak latency tăng dần là GC hoặc rò bộ nhớ; nhiều thread `BLOCKED` là lock; CPU trung bình thấp mà p99 cao là bị throttle bởi CPU limit (`nr_throttled`).
- **Bộ tạo tải** cũng có thể là bottleneck: server rảnh, k6 báo `dropped_iterations`. Chạy máy riêng, theo dõi CPU của nó.
- **JMH** đo một hàm trong một JVM; load test đo cả hệ thống. Hai câu hỏi khác nhau.
::::

## 4. Làm việc với AI

**Giao cho AI:** viết script k6/Gatling từ OpenAPI, sinh feeder dữ liệu, đọc báo cáo và thread dump.

**Tự kiểm:**

- [ ] Executor là open model (`constant-arrival-rate`, `injectOpen`), không `vus` + `duration` cho API công khai.
- [ ] Có threshold từ SLO và `dropped_iterations`.
- [ ] Id lấy ngẫu nhiên từ feeder cỡ production, không một id lặp lại.
- [ ] Báo cáo ghi môi trường, bậc tải, p99, lỗi, tài nguyên bão hoà đầu tiên.

## 5. Bài tập

### Bài 1: Closed model tự giảm tải

Công cụ closed: 50 user ảo, think time 1 s, response bình thường 200 ms, trong sự cố 2 s. Throughput công cụ tạo ra trước và trong sự cố? Production (open, 40 req/s) thấy gì?

::::deep[Lời giải Bài 1]
- Trước: 50 / (0,2 + 1) ≈ **41,7 req/s**. Trong sự cố: 50 / (2 + 1) ≈ **16,7 req/s**: công cụ tự giảm 60% tải đúng lúc server yếu.
- Production: người dùng vẫn đến 40 req/s. Server chậm vì quá tải thì không theo kịp, hàng đợi tăng tới timeout, retry của client làm tải tăng thêm. Giữ được 2 s thì theo định luật Little có 80 request đang chờ.
- Bài học: hành vi khi quá tải chỉ lộ ra với open model.
::::

### Bài 2: Duyệt báo cáo "p99 4 ms, đạt"

AI chạy JMeter Thread Group 200 thread, ramp 10 s, loop forever, trên staging 1 pod với DB 10.000 dòng, mọi request cùng `productId=1`, và kết luận "p99 4 ms, đạt SLO 300 ms ở 450 req/s". Liệt kê lý do không tin được.

::::deep[Lời giải Bài 2]
- **Closed model**: không chứng minh được 450 req/s đến đúng lịch; dễ dính coordinated omission.
- **Dữ liệu**: 10.000 dòng và một `productId` nằm gọn trong cache; production có hàng triệu dòng, phân bố lệch.
- **Môi trường**: 1 pod khác số pod, CPU limit, pool của production.
- **Thiếu**: hỗn hợp request, tỉ lệ lỗi, tài nguyên bão hoà, thời gian giữ tải (30 phút), warm-up.
- Làm lại: open model 450 req/s, feeder id ngẫu nhiên, môi trường cỡ production, threshold tự fail.
::::

## Tóm tắt

- Chọn loại test theo câu hỏi: load, stress, spike, soak, capacity.
- Mục tiêu bằng số từ SLO, ghi thành threshold tự fail.
- Người dùng thật là open model; closed model che quá tải.
- Coordinated omission làm p99 đẹp giả; đo từ thời điểm dự kiến.
- Gộp histogram rồi mới tính p99; tìm tài nguyên bão hoà đầu tiên.

Đọc thêm: [Ước lượng back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| load test | /loʊd test/ | test với tải dự kiến | "The load test runs at peak traffic times one and a half." |
| soak test | /soʊk test/ | test chạy dài | "The soak test found a connection leak after six hours." |
| arrival rate | /əˈraɪ.vəl reɪt/ | tốc độ request đến | "We model users with a fixed arrival rate, not a fixed number of threads." |
| think time | /θɪŋk taɪm/ | thời gian nghỉ giữa hai thao tác | "Each session has one to three seconds of think time." |
| coordinated omission | /koʊˈɔːr.dən.eɪ.tɪd oʊˈmɪʃ.ən/ | bỏ sót mẫu do công cụ chờ server | "Our old tool suffered from coordinated omission, so its p99 was meaningless." |
| tail latency | /teɪl ˈleɪ.tən.si/ | latency ở đuôi phân bố | "We optimise for tail latency because users feel the slowest calls." |
| throughput | /ˈθruː.pʊt/ | số request xử lý mỗi giây | "Throughput plateaued at eight hundred requests per second." |
| saturation | /ˌsætʃ.əˈreɪ.ʃən/ | mức bão hoà, việc đang chờ | "Saturation shows up as requests waiting for a connection." |
| bottleneck | /ˈbɑː.t̬əl.nek/ | điểm nghẽn | "The bottleneck moved from the pool to the database." |
| warm-up | /ˈwɔːrm.ʌp/ | giai đoạn khởi động | "We discard the first three minutes as JIT warm-up." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
