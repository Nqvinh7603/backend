---
title: "Performance test: load, stress, spike, soak và coordinated omission"
description: "Phân biệt load, stress, spike, soak và capacity test; đặt mục tiêu từ SLO; mô hình tải open và closed, arrival rate, think time; coordinated omission đo bằng thí nghiệm JDK 21 (p99 2,6 ms thành 975 ms); throughput, percentile, USE/RED; script k6 và Gatling Java DSL; dữ liệu, warm-up, tìm bottleneck, báo cáo kết quả và khi nào dùng JMH."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [performance-testing, load-testing, k6, gatling, coordinated-omission, latency-percentile]
---

Load test sai cho con số đẹp và một sự cố thật vài tuần sau. Bài này đi từ SLO tới mô hình tải, đo latency đúng, công cụ và tìm bottleneck; phần coordinated omission có thí nghiệm JDK 21 đo thật.

:::summary
- Load: tải dự kiến; stress: vượt tới khi gãy; spike: tăng vọt; soak: tải vừa nhiều giờ; capacity: mức tối đa đạt SLO.
- Mục tiêu bằng số từ SLO: "500 req/s, p99 < 300 ms, lỗi < 0,1%", test tự fail khi trượt.
- Người dùng đến theo **open model**; tool closed model (N user chờ response) tự giảm tải khi server chậm.
- Bẫy số 1: **coordinated omission**. Server đứng 1 s mỗi 5 s: đo kiểu closed ra p99 **2,6 ms**, đo đúng **975 ms**.
- Đọc percentile, không trung bình p99 giữa các instance; RED cho service, USE cho tài nguyên (CPU, pool, thread, lock, GC).

**Hình dung:** kiểm tra cây cầu: load cho xe chạy đúng giờ cao điểm, stress chất thêm tới khi nứt, soak cho chạy cả tuần xem có mỏi kim loại.
:::


::::sheet
### Các loại test
Loại test chọn theo **câu hỏi** cần trả lời, không theo công cụ. Cùng một script, chỉ khác hình dạng tải theo thời gian.

| Loại | Câu hỏi | Bắt được |
| --- | --- | --- |
| Load | Tải dự kiến đạt SLO? | Hồi quy hiệu năng |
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

## 1. Năm loại test, mỗi loại trả lời một câu hỏi

**Ý chính:** chọn loại test theo câu hỏi, không theo công cụ; cùng script, chỉ khác hình dạng tải.

| Loại | Câu hỏi | Tải |
| --- | --- | --- |
| Smoke | Script có chạy? | Rất nhỏ, 1–2 phút |
| Load | Tải dự kiến đạt SLO? | Tới peak, giữ 15–60 phút |
| Stress | Vượt tải thì gãy thế nào? | Quá peak tới khi lỗi |
| Spike | Tải nhảy vọt? | Gấp 5–10 lần ngay |
| Soak (endurance) | Chạy lâu có xuống cấp? | 70–80% peak, 4–24 giờ |
| Capacity (breakpoint) | Tối đa bao nhiêu còn đạt SLO? | Tăng từng bậc |

Stress tốt là gãy êm: trả 503 nhanh rồi hồi lại ([timeout và circuit breaker](/posts/timeout-retry-va-circuit-breaker)).

::::deep[Mỗi loại test bắt được gì]
| Loại | Bắt được |
| --- | --- |
| Smoke | Script sai, môi trường hỏng |
| Load | Hồi quy hiệu năng, cấu hình sai |
| Stress | Cách hệ thống gãy, có hồi lại không, timeout, retry storm |
| Spike | Tải từ thấp lên trong vài giây: autoscale chậm, pool chưa warm-up, hàng đợi đầy |
| Soak | Rò bộ nhớ, connection leak, log đầy đĩa |
| Capacity | Mỗi bậc giữ vài phút; điểm gãy, tài nguyên cạn đầu tiên |

Gãy xấu: treo mọi request rồi chết hẳn.
::::

## 2. Mục tiêu bắt đầu từ SLO

**Ý chính:** không có số thì không có pass hay fail.

- **Tốc độ:** peak thật (không phải trung bình ngày) × dự phòng: 300 req/s × 1,5 = 450 req/s; thiếu dữ liệu thì [ước lượng](/posts/uoc-luong-back-of-the-envelope).
- **Hỗn hợp:** 70% danh sách, 20% chi tiết, 10% đặt hàng.
- **Ngưỡng:** p95, p99 theo nhóm endpoint, tỉ lệ lỗi, CPU < 70% ở peak.

Mục tiêu đúng: "p99 < 300 ms ở 450 req/s trong 30 phút, lỗi < 0,1%", ghi vào script để pipeline tự fail.

::::deep[Chi tiết đặt mục tiêu]
- Mục tiêu là một câu có số và điều kiện, lấy từ SLO và lưu lượng thật: tốc độ đến, phân bố request, latency theo percentile, tỉ lệ lỗi. "Chịu tải tốt" không phải mục tiêu.
- Peak lấy từ metric production. Test một endpoint là đo một hệ thống khác.
- CPU < 70% ở peak để còn chỗ cho failover.
::::

## 3. Mô hình tải: open và closed

**Ý chính:** closed tự giảm tải khi server chậm; open gửi theo tốc độ cố định như người dùng thật. API công khai test bằng open.

```mermaid
flowchart LR
    subgraph Closed["Closed: N user cố định"]
        U[User ảo] -->|gửi| S1[Server]
        S1 -->|response| U
        U -->|nghỉ think time| U
    end
    subgraph Open["Open: tốc độ đến cố định"]
        A[Lịch đến: 500 req/s] -->|gửi đúng giờ| S2[Server]
        S2 -->|response về khi nào thì về| X[Ghi latency]
    end
```

Closed: throughput = N / (phản hồi + think time). 100 user, think 1 s, response 0,1 s: ~91 req/s; chậm thành 2 s: còn 33 req/s.

:::tradeoff[Open model hay closed model]{level=senior}
| Mô hình | Đúng với | Lưu ý |
| --- | --- | --- |
| **Open** | Traffic Internet | Cần đủ VU (virtual user) dự phòng |
| **Closed** | Số client cố định (worker, batch job) | Che giấu quá tải |

Trộn được: phiên đến theo open, trong phiên có think time.
:::

::::deep[Vì sao closed model che quá tải]
- Open lộ ra hàng đợi và timeout khi quá tải; thiếu VU thì request bị bỏ. Closed dễ cấu hình; còn đúng với pool connection của một service khác, người dùng nội bộ có giới hạn, worker đọc hàng đợi.

Closed giảm tải đúng lúc tải lẽ ra phải dồn lên. Mỗi user ảo của closed model gửi, chờ response, nghỉ (think time) rồi gửi tiếp. Open model gửi bất kể response; người dùng Internet không biết server đang chậm.
::::

## 4. Coordinated omission: đo sai một cách có hệ thống

**Ý chính:** công cụ chờ response **không gửi** lúc server đứng hình, nên bỏ sót đúng các request chờ lâu nhất. Sửa: tính latency từ lúc **lẽ ra phải gửi**, hoặc dùng open model.

Thí nghiệm: `HttpServer` của JDK, request ~1 ms, cứ 5 giây đứng 1 giây (như GC pause). Tải 200 req/s, 20 giây (4.000 request), warm-up 3 giây.

| Cách đo (ms) | avg | p99 | max |
| --- | --- | --- | --- |
| Closed, từ lúc gửi thật | **2,76** | **2,63** | 1.007 |
| Closed, từ lúc lẽ ra gửi | 147,6 | **974,7** | 1.007 |
| Open (virtual thread) | 106,8 | **956,9** | 1.011 |

Cách đo đầu chỉ ghi một mẫu chậm mỗi lần stall (~0,1% số mẫu), nên p99 đẹp dù người dùng chờ tới 1 giây. Trung bình 148 ms cũng vô nghĩa: đa số 2–3 ms.

::::deep[Mã nguồn thí nghiệm và lệnh chạy]
| Cách đo (ms) | avg | p50 | p90 | p99 | p99.9 | max |
| --- | --- | --- | --- | --- | --- | --- |
| Closed, tính từ lúc gửi thật | **2,76** | 1,72 | 2,11 | **2,63** | 1.002 | 1.007 |
| Closed, tính từ lúc lẽ ra gửi | 147,6 | 2,51 | 666,9 | **974,7** | 1.003 | 1.007 |
| Open (virtual thread), tính từ lúc lẽ ra gửi | 106,8 | 2,73 | 521,7 | **956,9** | 1.003 | 1.011 |

```java
// StallServer.java: mỗi request ~1 ms, cứ 5 s lại đứng hình 1 s
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.concurrent.Executors;

public class StallServer {
    static final Object LOCK = new Object();
    public static void main(String[] args) throws Exception {
        HttpServer s = HttpServer.create(new InetSocketAddress(8080), 1024);
        s.createContext("/", ex -> {
            synchronized (LOCK) { }               // bị chặn khi đang stall
            try { Thread.sleep(1); } catch (InterruptedException e) { }
            byte[] body = "ok".getBytes();
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        s.setExecutor(Executors.newFixedThreadPool(8));
        s.start();
        Thread.ofPlatform().daemon().start(() -> {
            while (true) {
                try { Thread.sleep(5000); synchronized (LOCK) { Thread.sleep(1000); } }
                catch (InterruptedException e) { return; }
            }
        });
    }
}
```

```java
// LoadGen.java: java LoadGen closed|open <rps> <seconds>
import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.locks.LockSupport;

public class LoadGen {
    public static void main(String[] a) throws Exception {
        String mode = a[0]; int rps = Integer.parseInt(a[1]); int secs = Integer.parseInt(a[2]);
        HttpClient c = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();
        HttpRequest req = HttpRequest.newBuilder(URI.create("http://localhost:8080/")).build();
        long interval = 1_000_000_000L / rps;
        long wEnd = System.nanoTime() + 3_000_000_000L;            // warm-up 3 s
        while (System.nanoTime() < wEnd) c.send(req, HttpResponse.BodyHandlers.discarding());
        long total = (long) rps * secs, start = System.nanoTime();
        if (mode.equals("closed")) {
            List<Long> naive = new ArrayList<>(), corrected = new ArrayList<>();
            for (long i = 0; i < total; i++) {
                long intended = start + i * interval;
                long now;
                while ((now = System.nanoTime()) < intended) LockSupport.parkNanos(intended - now);
                long sent = System.nanoTime();
                c.send(req, HttpResponse.BodyHandlers.discarding()); // chờ response: closed
                long done = System.nanoTime();
                naive.add(done - sent);          // bị coordinated omission
                corrected.add(done - intended);  // tính cả thời gian lẽ ra đã phải gửi
            }
            report("closed, from actual send", naive);
            report("closed, from intended send", corrected);
        } else {
            Queue<Long> lat = new ConcurrentLinkedQueue<>();
            CountDownLatch done = new CountDownLatch((int) total);
            for (long i = 0; i < total; i++) {
                long intended = start + i * interval;
                long now;
                while ((now = System.nanoTime()) < intended) LockSupport.parkNanos(intended - now);
                Thread.startVirtualThread(() -> {                  // không chờ: open
                    try { c.send(req, HttpResponse.BodyHandlers.discarding()); } catch (Exception e) { }
                    lat.add(System.nanoTime() - intended); done.countDown();
                });
            }
            done.await();
            report("open, from intended send", new ArrayList<>(lat));
        }
    }
    static void report(String name, List<Long> ns) {
        long[] v = ns.stream().mapToLong(Long::longValue).sorted().toArray();
        System.out.printf("%-28s n=%d avg=%.2f p50=%.2f p90=%.2f p99=%.2f p99.9=%.2f max=%.2f ms%n",
            name, v.length, Arrays.stream(v).average().orElse(0) / 1e6,
            p(v, 50), p(v, 90), p(v, 99), p(v, 99.9), v[v.length - 1] / 1e6);
    }
    static double p(long[] v, double q) { return v[(int) Math.ceil(q / 100 * v.length) - 1] / 1e6; }
}
```

```text
$ javac -d out StallServer.java LoadGen.java && java -cp out StallServer &
$ java -cp out LoadGen closed 200 20
closed, from actual send     n=4000 avg=2.76 p50=1.72 p90=2.11 p99=2.63 p99.9=1002.16 max=1006.61 ms
closed, from intended send   n=4000 avg=147.62 p50=2.51 p90=666.90 p99=974.67 p99.9=1003.20 max=1007.32 ms
$ java -cp out LoadGen open 200 20
open, from intended send     n=4000 avg=106.82 p50=2.73 p90=521.70 p99=956.94 p99.9=1003.32 max=1010.65 ms
```


Closed có sửa cho p90 cao hơn open (667 so với 522 ms). Lý do: sau mỗi lần stall, một thread phải gửi bù khoảng 200 request nối đuôi nhau, mỗi cái ~1,7 ms, nên phần bù cũng xếp hàng thêm. Open gửi bù song song, 8 thread server xử lý cùng lúc.

Tên do Gil Tene đặt: công cụ "phối hợp" với server để bỏ qua mẫu xấu. Máy: Apple M4 10 nhân, macOS 27.2, JDK 21.0.13, client và server cùng máy; ba lần chạy (lần cuối với đúng mã trong bài) lệch nhau dưới 3%. Open model cho p90 ≈ 0,52 s, khớp lý thuyết: khoảng 20% thời gian server đứng hình, request đến trong lúc đó chờ đều từ 0 tới 1 s. Trung bình 148 ms không ứng với request nào; số còn lại hàng trăm ms. Stall giả lập GC pause hay lock dài.
::::

:::pitfall[Công cụ closed model báo p99 đẹp trong khi người dùng chờ cả giây]{level=senior}
Dấu hiệu: throughput dưới mục tiêu mà latency ổn, hoặc max rất lớn, p99 rất nhỏ. Dùng open model (k6 `constant-arrival-rate`, Gatling `injectOpen`, JMeter Open Model Thread Group) hoặc wrk2 (có sửa coordinated omission), luôn so throughput đạt được với mục tiêu.
:::

## 5. Đo gì: throughput, percentile, lỗi và saturation

**Ý chính:** mỗi bậc tải cần bốn số: throughput đạt được, p50/p95/p99, tỉ lệ lỗi, mức bão hoà tài nguyên.

- **RED** (mỗi endpoint): Rate, Errors (kể cả timeout phía client), Duration.
- **USE** (mỗi tài nguyên): Utilization, Saturation (việc đang **chờ**), Errors.

Saturation báo sớm hơn utilization: thời gian phản hồi ≈ thời gian phục vụ / (1 − utilization), 80% bận là gấp 5 lần, 90% gấp 10 lần.

:::pitfall[Lấy trung bình p99 của nhiều instance]{level=mid}
p99 của 10 pod trung bình ra không phải p99 của service. Gộp **histogram** rồi mới tính: Prometheus `histogram_quantile` trên tổng bucket, hoặc `publishPercentileHistogram` của Micrometer.
:::

::::deep[RED, USE và định luật Little]
RED mô tả service từ phía người dùng (Rate là req/s, Duration là phân bố latency), USE mô tả từng tài nguyên bên trong (Utilization là bận bao nhiêu %; Saturation là run queue, request chờ connection, thread chờ lock). Latency tăng vọt ở "khuỷu" trước khi CPU chạm 100% (công thức trên là của hàng đợi đơn giản M/M/1). Histogram là các bucket đếm. Percentile không cộng hay trung bình được; đừng dùng percentile tính sẵn ở từng pod.

:::til[Định luật Little kiểm tra chéo số đo]{level=mid}
L = λ × W áp dụng cho mọi hệ thống ổn định. 400 req/s và latency trung bình 50 ms nghĩa là trung bình 20 request đang được xử lý. Nếu server có 200 thread mà luôn bận hết, số liệu đang mâu thuẫn: có hàng đợi bị giấu ở đâu đó, hoặc công cụ đo sai. Dùng nó để định cỡ pool: số connection cần ≈ tốc độ query × thời gian giữ connection.
:::
::::

## 6. Công cụ: k6, Gatling, JMeter

**Ý chính:** k6 (JavaScript) gọn cho API và CI; Gatling (DSL Java/Kotlin/Scala) hợp team Java, báo cáo HTML tốt; JMeter (GUI, XML) nhiều giao thức nhưng mặc định closed model.

```javascript
// k6: open model 450 req/s trong 30 phút, fail nếu trượt SLO
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    peak: {
      executor: 'constant-arrival-rate',  // open model
      rate: 450, timeUnit: '1s', duration: '30m',
      preAllocatedVUs: 200, maxVUs: 1000, // thiếu VU thì iteration bị bỏ (dropped_iterations)
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{name:listProducts}': ['p(95)<150', 'p(99)<300'],
    dropped_iterations: ['count<1'],      // tải mục tiêu thật sự đã được tạo ra
  },
};

export default function () {
  const page = Math.floor(Math.random() * 50);
  const res = http.get(`${__ENV.BASE_URL}/products?page=${page}`, { tags: { name: 'listProducts' } });
  check(res, { 'status 200': (r) => r.status === 200 });
}
```


::::deep[So sánh công cụ và phác thảo Gatling Java DSL]
| Công cụ | Viết script | Open model | Điểm mạnh | Điểm yếu |
| --- | --- | --- | --- | --- |
| k6 | JavaScript | `constant-arrival-rate`, `ramping-arrival-rate` | Gọn, threshold làm pass/fail, hợp CI | Không chạy thư viện Java trong script |
| Gatling | Java, Kotlin, Scala DSL | `injectOpen` (và `injectClosed`) | Cùng ngôn ngữ với team, báo cáo đẹp, hiệu quả tài nguyên | Phải học DSL, build bằng Maven/Gradle |
| JMeter | GUI, lưu XML | Open Model Thread Group (từ 5.5) | Nhiều giao thức (JDBC, JMS), cộng đồng lớn | File XML khó review, tốn tài nguyên |

```java
import static io.gatling.javaapi.core.CoreDsl.*;
import static io.gatling.javaapi.http.HttpDsl.*;

import io.gatling.javaapi.core.*;
import io.gatling.javaapi.http.*;
import java.time.Duration;

public class ProductSimulation extends Simulation {

    HttpProtocolBuilder httpProtocol = http
        .baseUrl(System.getProperty("baseUrl", "http://localhost:8080"))
        .acceptHeader("application/json");

    FeederBuilder<String> users = csv("users.csv").random();   // dữ liệu thật, không lặp một id

    ScenarioBuilder browse = scenario("browse then view")
        .feed(users)
        .exec(http("listProducts").get("/products?page=#{page}").check(status().is(200)))
        .pause(Duration.ofSeconds(1), Duration.ofSeconds(3))     // think time trong phiên
        .exec(http("productDetail").get("/products/#{productId}").check(status().is(200)));

    {
        setUp(browse.injectOpen(                                 // open model: phiên đến theo tốc độ
                rampUsersPerSec(10).to(200).during(Duration.ofMinutes(2)),
                constantUsersPerSec(200).during(Duration.ofMinutes(30))))
            .protocols(httpProtocol)
            .assertions(
                global().responseTime().percentile(99.0).lt(300),
                global().failedRequests().percent().lt(0.1));
    }
}
```

`injectOpen` điều khiển tốc độ **phiên** đến; trong một phiên, các request vẫn nối đuôi nhau như người dùng thật. Script này chưa được chạy trong lúc viết bài (không dựng project Gatling), chỉ đối chiếu API với tài liệu Gatling.
::::

## 7. Môi trường, dữ liệu và warm-up

**Ý chính:** cấu hình, dữ liệu, kiểu truy cập phải giống production; dữ liệu nhỏ nằm gọn trong cache cho số đẹp giả.

- **Môi trường:** cùng loại máy, CPU/memory limit, số pod, pool ([JVM trong container](/posts/bo-nho-ao-page-cache-va-jvm)); bên thứ ba thay bằng stub có độ trễ thật.
- **Dữ liệu:** DB cỡ production, phân bố thật, id ngẫu nhiên từ feeder.
- **Warm-up:** bỏ vài phút đầu, nhưng đo riêng cold start ([deploy](/posts/chien-luoc-deploy-rolling-blue-green-canary), autoscale).

:::pitfall[Bộ tạo tải là bottleneck chứ không phải server]{level=mid}
Server rảnh, throughput không tăng, k6 báo `dropped_iterations`. Chạy máy riêng, theo dõi CPU, chia nhiều máy, thử endpoint rỗng để biết giới hạn của chính công cụ.
:::

::::deep[Chi tiết môi trường, dữ liệu, warm-up]
- Bên thứ ba ví dụ thanh toán, SMS. Phân bố thật: vài khách hàng có rất nhiều đơn.
- Cold start là lúc pod mới nhận traffic.
- Máy tạo tải hết CPU hay cổng mạng thì tự giới hạn throughput và cộng latency của chính nó.

JVM chạy chậm lúc đầu (thông dịch, rồi JIT C1, C2 biên dịch dần), cache và pool chưa warm-up. Id cố định thay vì feeder sẽ nằm gọn trong cache.
::::

## 8. Tìm bottleneck

**Ý chính:** tăng tải từng bậc, tìm tài nguyên **bão hoà đầu tiên**: hàng đợi tăng khi throughput ngừng tăng.

| Triệu chứng | Nghi ngờ |
| --- | --- |
| CPU thấp, thread chờ `getConnection` | Pool DB cạn |
| Soak: latency tăng dần | GC, rò bộ nhớ |
| Throughput đứng, thread pool đầy | Thiếu thread, gọi blocking |
| Nhiều thread `BLOCKED` | Lock trong app |
| DB CPU cao, lock wait | SQL chậm, N+1, khoá dòng |
| CPU trung bình thấp, p99 cao | Throttle bởi CPU limit |
| Không biết chậm ở service nào | Một hop trong chuỗi gọi |

Sửa từng chỗ, đo lại; bottleneck dời chỗ là tiến triển.

::::deep[Cách xác nhận từng bottleneck]
| Triệu chứng | Nghi ngờ | Xác nhận bằng |
| --- | --- | --- |
| CPU thấp, thread chờ `getConnection` | Pool DB cạn ([kích thước pool](/posts/uoc-luong-back-of-the-envelope)) | `hikaricp.connections.pending`, thời gian acquire |
| Soak: latency tăng dần, có lúc nhảy vọt | GC, rò bộ nhớ ([JVM](/posts/bo-nho-ao-page-cache-va-jvm)) | GC log, JFR, heap sau full GC |
| Throughput đứng, thread pool đầy | Thiếu thread, gọi blocking ([thread pool](/posts/executorservice-va-virtual-thread)) | `jcmd <pid> Thread.print` |
| Nhiều thread `BLOCKED` cùng monitor | Lock trong app ([deadlock](/posts/race-condition-volatile-deadlock)) | Thread dump, JFR lock profiling |
| DB CPU cao, lock wait | SQL chậm, N+1, khoá dòng ([EXPLAIN ANALYZE](/posts/explain-analyze-postgres-thuc-hanh), [lock InnoDB](/posts/innodb-lock-va-data-locks)) | `EXPLAIN ANALYZE`, slow log, `data_locks` |
| CPU trung bình thấp, p99 cao | Throttle bởi CPU limit ([CPU quota](/posts/he-dieu-hanh-kernel-process-thread)) | `nr_throttled` trong cgroup |
| Không biết chậm ở service nào | Một hop trong chuỗi gọi | Trace ([distributed tracing](/posts/distributed-tracing-opentelemetry)) |

Latency soak có lúc nhảy vọt; thread `BLOCKED` thường cùng một monitor.
::::

## 9. Báo cáo kết quả và JMH

**Ý chính:** báo cáo phải để người khác chạy lại và so được; JMH trả lời câu khác: đoạn code nào nhanh hơn trong một JVM.


:::tradeoff[JMH hay load test]{level=senior}
| | JMH (Java Microbenchmark Harness) | Load test |
| --- | --- | --- |
| Đo | Một hàm trong một JVM | Cả hệ thống dưới tải |
| Hợp để | Chọn giữa hai cách cài đặt | SLO và dung lượng |
| Không thấy | Mạng, DB, lock, GC dưới tải thật | Khác biệt giữa hai cách viết một hàm |

Cải thiện 30% trong JMH có thể không đổi p99 nếu hàm chỉ chiếm 2% thời gian request: profile trước.
:::

::::deep[Mẫu báo cáo, khung JMH và lỗi hay gặp]
Mẫu báo cáo kết quả (để người khác chạy lại và so được):

1. Mục tiêu và ngưỡng (từ SLO), kết luận pass/fail trong một câu.
2. Môi trường: phiên bản, cấu hình, số pod, kích thước dữ liệu, vị trí máy tạo tải.
3. Mô hình tải: open hay closed, hỗn hợp request, thời gian warm-up và giữ tải.
4. Bảng mỗi bậc: req/s đạt được, p50/p95/p99/max, tỉ lệ lỗi, CPU, pool, GC.
5. Bottleneck, bằng chứng (biểu đồ, thread dump), đề xuất, và so với lần chạy trước.


```java
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@Warmup(iterations = 5, time = 1)
@Measurement(iterations = 5, time = 1)
@Fork(2)                                  // chạy trong JVM mới, tránh nhiễu giữa các benchmark
@State(Scope.Benchmark)
public class ParseBenchmark {
    String input = "2026-11-18T10:15:30Z";

    @Benchmark
    public Instant parse() {              // trả về kết quả để JIT không xoá code
        return Instant.parse(input);
    }

    @Benchmark
    public void parseIntoBlackhole(Blackhole bh) {
        bh.consume(Instant.parse(input));
    }
}
```

JMH lo warm-up, fork và chống JIT xoá code; hợp để chọn parser, thuật toán, cấu trúc dữ liệu. Load test trả lời câu hỏi về SLO và dung lượng nhưng quá thô để so hai cách viết một hàm. Profile trước, rồi mới microbenchmark.

Lỗi hay gặp: tự đo bằng `System.nanoTime()` trong vòng lặp (dính warm-up, dead code elimination), input là hằng số nên JIT gấp lại (constant folding), chỉ chạy một fork. Đoạn này là khung tham khảo, chưa chạy trong lúc viết bài.
::::

## Bài tập

### Bài 1: Closed model tự giảm tải

Công cụ chạy closed model: 50 user ảo, think time 1 s. Bình thường response mất 200 ms. Trong một sự cố, response tăng lên 2 s. Throughput mà công cụ tạo ra trước và trong sự cố là bao nhiêu? Production thật (open model, 40 req/s) sẽ thấy gì trong sự cố đó?

::::deep[Lời giải Bài 1]
- Trước sự cố: throughput = N / (R + Z) = 50 / (0,2 + 1) ≈ **41,7 req/s**.
- Trong sự cố: 50 / (2 + 1) ≈ **16,7 req/s**. Công cụ tự giảm tải 60% đúng lúc server yếu, nên server có thể "hồi" và báo cáo trông dễ chịu.
- Production: người dùng vẫn đến 40 req/s. Nếu server chậm vì quá tải, nó không theo kịp 40 req/s, hàng đợi tăng liên tục, latency tăng tới khi timeout, và retry của client làm tải còn tăng thêm. Nếu server vẫn giữ được 2 s, định luật Little cho 40 × 2 = 80 request đang xử lý cùng lúc, nhiều hơn 50 mà công cụ tạo ra. Test đã đo một tải nhẹ hơn thực tế.
- Bài học: muốn biết hành vi khi quá tải, dùng open model với `rate` cố định, và theo dõi số request đang chờ.
::::

### Bài 2: Tự viết bộ tạo tải không bị coordinated omission

Viết một bộ tạo tải bằng Java 21 gửi đúng 200 req/s và ghi latency đúng ngay cả khi server đứng hình. Chạy với một server giả lập stall và so với cách đo đơn giản.

::::deep[Lời giải Bài 2]
Lời giải chính là `LoadGen` ở phần 4. Ba ý quan trọng:

1. Mỗi request có **thời điểm dự kiến** `start + i × interval`, tính trước, không phụ thuộc request trước đã xong chưa.
2. Latency = thời điểm nhận response − thời điểm dự kiến (không phải thời điểm gửi thật).
3. Để gửi đúng lịch khi server chậm, mỗi request chạy trên một virtual thread riêng; số request đang bay lúc stall ≈ 200 req/s × 1 s = 200 (định luật Little), virtual thread chịu được dễ dàng.

Kết quả đo đã có trong bảng phần 4: cách đo đơn giản p99 = 2,63 ms, cách đúng p99 ≈ 957–975 ms. Bản production nên lưu latency vào HdrHistogram (có sẵn hàm `recordValueWithExpectedInterval` để sửa coordinated omission) thay vì danh sách `Long`.
::::

## Ghi nhớ

- [ ] Nói được mỗi loại test (load, stress, spike, soak, capacity) trả lời câu hỏi gì.
- [ ] Viết được mục tiêu bằng số từ SLO và biến nó thành threshold tự fail.
- [ ] Giải thích được vì sao closed model che giấu quá tải.
- [ ] Giải thích được coordinated omission bằng ví dụ có số, và cách sửa.
- [ ] Không lấy trung bình p99; gộp histogram rồi mới tính.
- [ ] Từ một triệu chứng, chỉ ra tài nguyên nghi ngờ và công cụ xác nhận.

Đọc thêm cho thời AI: [Đánh giá output LLM](/posts/danh-gia-output-llm), đo chất lượng, token và thời gian của prompt mới trước khi merge.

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
