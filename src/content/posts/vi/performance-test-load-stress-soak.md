---
title: "Performance test: load, stress, spike, soak và coordinated omission"
description: "Load test báo p99 3 ms, ba tuần sau người dùng ngồi chờ cả giây. Vì sao công cụ đo bỏ sót đúng những request chậm nhất, cách viết script k6 để không bị lừa, và khi nào cần load, stress, spike hay soak test."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [performance-testing, load-testing, k6, gatling, coordinated-omission, latency-percentile]
---

:::summary
Nhiều công cụ load test gửi xong thì chờ trả lời rồi mới gửi tiếp, nên lúc server đứng hình chúng cũng đứng theo và không ghi lại gì. Với API công khai, hãy gửi theo tốc độ cố định và đặt ngưỡng ngay trong script. Kết quả chỉ đáng tin khi dữ liệu và môi trường gần giống production.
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

Team chạy load test với 100 user ảo, p99 ra 3 ms, ký duyệt cho lên production. Ba tuần sau có người than trang đứng cả giây. Nhìn log GC thì đúng là thỉnh thoảng JVM dừng 1 giây. Lúc test nó cũng dừng như vậy, mà báo cáo không có dấu vết gì.

## Công cụ đo cũng đứng hình theo

Dựng lại chuyện này bằng một chương trình Java nhỏ trên JDK 21: server trả lời trong khoảng 1 ms, cứ 5 giây thì đứng 1 giây, tải 200 request mỗi giây trong 20 giây. Người dùng tới đúng lúc server đứng thì phải chờ, và khoảng đó chiếm một phần năm thời gian.

Công cụ gửi một request, chờ trả lời, rồi mới gửi tiếp cho ra p99 là 2,63 ms. Mỗi lần server đứng, nó chỉ có đúng một request bị kẹt, còn 199 request đáng lẽ phải gửi trong giây đó thì nó không gửi. Tính lại độ trễ từ lúc mỗi request lẽ ra phải đi, p99 thành 974,7 ms. Gửi đúng lịch, không chờ ai, thì ra 956,9 ms.

Lỗi đo này có tên là coordinated omission. Nó nguy hiểm vì con số sai lại rất đẹp.

```mermaid
flowchart LR
  SLO["SLO: 450 req/s, p99 < 300 ms"] --> M["Mô hình tải open"]
  M --> T["Load, stress, spike, soak"]
  T --> R["RED + USE: bão hoà đầu tiên"]
  M -.->|"closed model"| CO["Coordinated omission: p99 đẹp giả"]
```

Kiểu gửi xong rồi chờ gọi là closed model. Ngoài chuyện đo sai, nó còn tự giảm tải khi server chậm. 100 user, mỗi người nghỉ 1 giây giữa hai lần bấm, server trả lời trong 0,1 giây thì được khoảng 91 request mỗi giây. Server chậm thành 2 giây thì chỉ còn 33. Người dùng thật trên Internet không biết server đang mệt mà nhường, họ cứ tới. Cách gửi theo lịch cố định gọi là open model, và API công khai thì nên test kiểu này. Closed model vẫn đúng khi số bên gọi là cố định, như mười worker đọc hàng đợi.

## Một script tự biết trượt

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

`constant-arrival-rate` là open model của k6. Con số 450 lấy từ giờ cao điểm thật là 300 request mỗi giây, nhân 1,5 để dự phòng. Các ngưỡng trong `thresholds` lấy từ cam kết với người dùng, không đạt thì k6 thoát với mã lỗi và pipeline đỏ, khỏi cần ai ngồi đọc biểu đồ rồi gật đầu.

Dòng dễ bỏ qua là `dropped_iterations`. Khi máy chạy k6 không đủ sức, nó lặng lẽ bỏ bớt request và bạn tưởng server chịu được 450. Có dòng này thì lần chạy đó bị tính là trượt.

Số trang lấy ngẫu nhiên cũng có lý do. Gọi mãi một trang thì dữ liệu nằm sẵn trong cache, đo ra tốc độ của cache. Database test cũng phải có cỡ gần production, và vài phút đầu lúc JVM còn đang nóng máy thì bỏ khỏi kết quả.

## Cùng script đó, đổi hình dạng tải

Giữ 450 trong 30 phút để xem tải dự kiến có đạt không, đó là load test, nên chạy trước mỗi bản phát hành lớn. Tăng dần tới khi gãy là stress test, để xem nó gãy thế nào: trả 503 nhanh rồi tự hồi thì tốt, treo luôn cả sau khi tải đã giảm thì phải sửa. Spike test đổ tải vào trong vài giây, hợp khi sắp có flash sale. Soak test giữ tải vừa phải nhiều giờ liền để lộ ra thứ rò rỉ từ từ, như connection mượn mà không trả.

Có thời gian cho hai loại thôi thì mình chọn load và soak, vì chúng bắt được nhiều lỗi thường gặp nhất.

## Tải không lên nữa mà CPU mới 40%

Tăng từng bậc, tới 800 request mỗi giây thì đứng lại, trong khi CPU còn rảnh. Nghĩa là request đang xếp hàng ở đâu đó. Chỗ xem đầu tiên là connection pool: thread dump thấy nhiều thread chờ `getConnection` thì pool đã cạn. Nhiều thread `BLOCKED` thì là khoá trong code. CPU trung bình thấp mà p99 cao thì xem container có bị bóp bởi CPU limit không, qua chỉ số `nr_throttled`. Sửa xong một chỗ, chỗ nghẽn sẽ chuyển sang nơi khác, nên phải đo lại từ đầu.

Lúc gộp số từ 10 pod, đừng lấy trung bình của 10 cái p99. Một pod rất chậm sẽ chìm mất giữa chín pod kia. Phải cộng histogram của các pod lại rồi mới tính p99, `histogram_quantile` của Prometheus làm được việc này.

## Bài tập

### Bài 1: Closed model tự giảm tải

Công cụ closed model chạy 50 user ảo, mỗi người nghỉ 1 giây giữa hai lần gọi. Bình thường server trả lời trong 200 ms, lúc có sự cố là 2 giây. Công cụ tạo ra bao nhiêu request mỗi giây trước và trong sự cố? Production nhận 40 request mỗi giây thì lúc đó thấy gì?

::::deep[Lời giải Bài 1]
Trước sự cố: 50 / (0,2 + 1), khoảng 41,7 request mỗi giây. Trong sự cố: 50 / (2 + 1), khoảng 16,7. Công cụ đã tự bớt 60% tải đúng lúc server yếu.

Ở production, người dùng vẫn tới 40 request mỗi giây. Nếu server giữ được mức 2 giây thì lúc nào cũng có 40 × 2 = 80 request đang nằm trong hệ thống, so với 8 lúc bình thường. Pool hay thread không đủ cho 80 thì hàng đợi dài ra, tới timeout, client thử lại và tải còn tăng thêm.

Test bằng closed model thì không bao giờ thấy được đoạn đó.
::::

### Bài 2: Duyệt báo cáo "p99 4 ms, đạt"

AI chạy JMeter với 200 thread, tăng tải trong 10 giây, lặp mãi, trên staging có 1 pod và database 10.000 dòng, mọi request cùng `productId=1`. Nó kết luận "p99 4 ms, đạt SLO 300 ms ở 450 request mỗi giây". Vì sao chưa tin được?

::::deep[Lời giải Bài 2]
Thread Group của JMeter là closed model, nên không chứng minh được 450 request mỗi giây có tới đúng lịch, và p99 dễ dính coordinated omission.

Một `productId` và 10.000 dòng thì nằm gọn trong cache. Production có hàng triệu dòng, và khách không ai xem cùng một sản phẩm.

Staging có 1 pod, khác số pod, CPU limit và cỡ pool của production.

Báo cáo cũng thiếu tỉ lệ lỗi, thời gian giữ tải và tài nguyên nào đầy trước. Chạy lại bằng open model 450 request mỗi giây trong 30 phút, id ngẫu nhiên, dữ liệu cỡ thật, ngưỡng nằm trong script.
::::

Muốn ước lượng trước mức tải cần test thì xem [Ước lượng back-of-the-envelope](https://steelreed.com/posts/uoc-luong-back-of-the-envelope/).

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
