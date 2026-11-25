---
title: "Xử lý sự cố production và viết postmortem"
description: "Vòng đời sự cố (phát hiện, phân loại, giảm thiệt hại, khắc phục, rút kinh nghiệm), mức độ SEV, vai trò incident commander/comms/ops, ưu tiên mitigate trước, mẫu thông báo, debug từng bước metric → log → trace, tám mẫu sự cố backend hay gặp với tín hiệu, việc làm đầu tiên và cách sửa, mẫu postmortem blameless có ví dụ, action item thật sự ngăn tái diễn, và on-call."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [incident-response, postmortem, on-call, sre, debugging]
---

Lúc 2 giờ sáng, API trả 503, năm người cùng mở dashboard, mỗi người thử một giả thuyết, không ai báo khách hàng. Bài này là quy trình tránh cảnh đó: ai làm gì, debug theo thứ tự nào, viết postmortem sao cho lỗi không lặp lại.

:::summary
- Vòng đời: phát hiện → phân loại → **giảm thiệt hại** → khắc phục → rút kinh nghiệm.
- Mitigate trước khi tìm gốc: lỗi sau một thay đổi thì rollback trước.
- Ba vai trò: incident commander điều phối (không tự debug), comms thông báo, ops làm kỹ thuật.
- Debug: cái gì vừa thay đổi → metric (ở đâu, từ lúc nào) → log (lỗi gì) → trace (chậm ở đâu).
- Chữ ký: pool cạn là `active = max` có người chờ; OOMKilled là exit 137.
- Postmortem blameless hỏi "hệ thống nào cho phép", không hỏi "ai làm"; action item có owner, hạn.

**Hình dung:** đội cứu hoả: chỉ huy đứng ngoài nhìn toàn cảnh, một người báo tin, đội còn lại dập lửa; điều tra nguyên nhân làm sau khi lửa tắt.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  D[Phát hiện] --> T["Phân loại SEV"]
  T --> R["Gán vai trò: IC, comms, ops"]
  R --> M["Mitigate: rollback, flag off, scale, shed load"]
  M --> S["Khắc phục gốc"]
  S --> L["Postmortem blameless"]
  L --> A["Action item: owner + hạn"]
  A -.->|"chặn lặp lại"| D
  M -.-> C["Thông báo định kỳ"]
```

::::sheet
### Vòng đời một sự cố
Sự cố đi qua năm bước, mỗi bước trả lời một câu hỏi. Đo bằng **MTTD** (bao lâu mới phát hiện) và **MTTR** (bao lâu mới phục hồi).

```mermaid
flowchart TD
  A["Phát hiện: người dùng bị gì?"] --> B["Phân loại: SEV mấy?"]
  B --> C["Mitigate: hết lỗi ngay"]
  C --> D["Khắc phục gốc"]
  D --> E["Postmortem + action item"]
  E -.->|"chặn lặp lại"| A
```

### Mức SEV và ba vai trò
**SEV** viết theo ảnh hưởng người dùng, quyết định gọi ai và cập nhật bao lâu. Tách người điều phối (**IC**) khỏi người sửa.

| Vai trò | Làm gì |
| --- | --- |
| IC | Điều phối, quyết rollback, không tự debug |
| Comms | Thông báo nội bộ và khách hàng |
| Ops | Làm kỹ thuật, báo IC trước |
| Scribe | Ghi dòng thời gian |

### Mitigate trước, tìm gốc sau
Việc đầu tiên là người dùng **hết lỗi**, không phải hiểu lỗi. Lỗi bắt đầu sau một thay đổi thì **rollback** trước khi điều tra.

- Rollback deploy hoặc config: mặc định, đã chạy ổn hôm qua
- Tắt feature flag: nhanh nhất nếu có kill switch
- Scale out: vô ích nếu nghẽn ở DB
- Shed load (cắt tải): rate limit, trả 503 sớm

### Debug từ rộng tới hẹp
Hỏi cái gì vừa thay đổi, rồi **metric** (ở đâu, từ lúc nào), **log** (lỗi gì), **trace** (chậm ở bước nào). Mỗi lần một giả thuyết.

```mermaid
flowchart TD
  A["5xx, p99 tăng"] --> B{"Vừa thay đổi gì?"}
  B -->|"deploy, flag"| R["Đảo ngược"]
  B -->|"không rõ"| C["Metric RED, USE"]
  C --> D["Log: nhóm theo exception"]
  D --> E["Trace: span chậm"]
```

### Chữ ký của các mẫu sự cố
Phần lớn sự cố rơi vào vài mẫu quen; nhận ra **tín hiệu** là biết việc làm đầu tiên.

| Tín hiệu | Mẫu |
| --- | --- |
| `active = max`, `pending > 0` | Cạn connection pool |
| Exit code 137, không stack trace | OOMKilled bởi cgroup |
| `df` đầy, `du` không thấy | File đã xoá còn mở |
| Lỗi TLS cùng một thời điểm | Chứng chỉ hết hạn |

### Postmortem blameless
Hỏi "**hệ thống nào** cho phép lỗi này", không hỏi "ai làm". **Action item** có owner, hạn, và thay đổi hệ thống.

- Ưu tiên: loại bỏ → tự động chặn → phát hiện sớm
- Yếu: "cẩn thận hơn khi viết query"
- Tốt: "CI fail nếu query quét toàn bảng lớn"
- Chọn 3–5 việc tác động lớn nhất, theo dõi tới xong

### Ghi nhớ
- Năm bước: phát hiện, phân loại, mitigate, khắc phục, rút kinh nghiệm.
- Chưa chắc thì khai báo SEV cao, hạ xuống sau.
- Lấy thread dump, heap dump, log trước khi restart.
- Alert theo triệu chứng, mỗi alert có một runbook.
### Điểm phỏng vấn
- Vì sao IC không tự debug? → Phải giữ bức tranh chung: người, rollback, thông báo.
- Rollback hay fix forward? → Mặc định rollback; fix forward khi rollback không an toàn.
- Pool cạn, có tăng pool không? → Không vội; tìm vì sao connection bị giữ lâu.
### Lỗi thường gặp
- Mọi người cùng debug, không ai điều phối, không ai báo khách.
- Tăng `maximumPoolSize` khi DB đã 95% CPU, dồn thêm tải.
- Action item "nhắc team double-check": lần sau vẫn mắc đúng lỗi.
::::

## 1. Vòng đời một sự cố

**Ý chính:** năm bước, mỗi bước trả lời một câu; bỏ bước nào thì sự cố kéo dài hoặc lặp lại.

| Bước | Câu hỏi | Đầu ra |
| --- | --- | --- |
| Phát hiện (detect) | Người dùng đang bị gì? | alert, kênh sự cố |
| Phân loại (triage) | Nặng cỡ nào, ai bị? | mức SEV, IC |
| Giảm thiệt hại (mitigate) | Hết lỗi **ngay** thế nào? | dịch vụ phục hồi |
| Khắc phục (resolve) | Sửa gốc thế nào? | bản vá, dọn dữ liệu |
| Rút kinh nghiệm (learn) | Vì sao hệ thống cho phép? | postmortem, action item |

Đo bằng **MTTD** (tới lúc phát hiện) và **MTTR** (tới lúc phục hồi). Người dùng báo trước alert là MTTD tệ, tự nó là một action item.

::::deep[Đầu ra chi tiết từng bước]
- Phát hiện: alert hoặc báo cáo của người dùng, rồi mở kênh sự cố.
- Phân loại: chọn mức SEV và chỉ định IC.
- Mitigate: dịch vụ phục hồi, có thể chưa biết gốc.
- Khắc phục: bản vá và dọn dữ liệu sai.
::::

## 2. Mức độ nghiêm trọng (SEV)

**Ý chính:** SEV quyết định gọi ai, cập nhật bao lâu; tiêu chí viết theo ảnh hưởng người dùng.

| Mức | Tiêu chí | Phản ứng |
| --- | --- | --- |
| SEV1 | Chức năng chính ngừng, mất tiền, rò dữ liệu | IC + on-call các team, 30 phút/lần |
| SEV2 | Chức năng chính lỗi một phần | On-call + IC, mỗi giờ |
| SEV3 | Chức năng phụ lỗi | Trong giờ làm |
| SEV4 | Chưa ai bị ảnh hưởng | Ticket |

:::til[Khai báo cao rồi hạ xuống rẻ hơn khai báo thấp rồi nâng lên]{level=mid}
Hạ SEV2 xuống SEV3 tốn vài tin nhắn; khai SEV3 cho một SEV1 thật mất 30 phút đầu, lúc thiệt hại lớn nhất.
:::

::::deep[Ghi chú về bảng SEV]
- Tiêu chí theo ảnh hưởng người dùng để người trực không phải cân nhắc lúc 2 giờ sáng; SEV cũng quyết định báo cho ai.
- Bảng là ví dụ tự đặt; mỗi công ty tự định nghĩa và chỉnh theo mình.
- SEV1: chức năng chính ngừng cho đa số; còn báo lãnh đạo. SEV2 thường có cách tạm; SEV3 ít người bị. SEV3 do on-call xử lý trong giờ làm. SEV4 là rủi ro, cảnh báo sớm.
- Khai thấp mất 30 phút đầu vì thiếu người và không ai báo khách hàng.
::::

## 3. Vai trò khi xử lý sự cố

**Ý chính:** tách người điều phối khỏi người sửa; một người làm cả hai sẽ làm dở cả hai.

| Vai trò | Làm gì |
| --- | --- |
| **Incident commander (IC)** | Điều phối, quyết rollback, gọi thêm người; **không** tự debug |
| **Comms** | Thông báo nội bộ và khách hàng đúng nhịp |
| **Ops / chuyên gia** | Làm kỹ thuật, báo IC trước thao tác nguy hiểm |
| **Scribe** | Ghi dòng thời gian cho postmortem |

:::pitfall[Mọi người cùng debug, không ai điều phối]{level=senior}
Hai người cùng restart, một người rollback trong khi người khác deploy bản vá. Mọi thay đổi production phải được IC đồng ý và ghi vào kênh sự cố.
:::

::::deep[Nguồn gốc mô hình và sự cố nhỏ]
- Một người vừa debug, vừa trả lời sếp, vừa cập nhật status page sẽ làm dở cả ba.
- Mô hình lấy từ Incident Command System của ngành cứu hộ, được sách SRE của Google phổ biến cho phần mềm.
- IC buộc phải nhảy vào debug thì giao vai IC cho người khác một cách rõ ràng.
- IC còn gán vai trò, chọn hướng mitigate, tuyên bố kết thúc. Thay đổi chồng chéo làm sự cố dài hơn và không ai dựng lại được chuyện gì đã xảy ra.
- Comms giữ câu hỏi ngoài kênh kỹ thuật. Dòng thời gian của scribe là nguyên liệu chính của postmortem.
- Sự cố nhỏ thì một người kiêm nhiều vai, nhưng vẫn nói rõ "mình đang là IC". Không ai báo khách hàng cũng là một hậu quả hay gặp.
::::

## 4. Mitigate trước, tìm nguyên nhân sau

**Ý chính:** việc đầu tiên là người dùng hết lỗi, không phải hiểu lỗi; lỗi bắt đầu sau một thay đổi thì đảo ngược nó trước.

| Cách | Dùng khi |
| --- | --- |
| Rollback deploy/config | lỗi sau một thay đổi |
| Tắt feature flag | tính năng mới lỗi; nhanh nhất nếu có kill switch |
| Scale out | tải tăng thật; vô ích nếu nghẽn ở DB |
| Cắt tải (shed load) | quá tải, một client gây hại |
| Failover / drain node | một node, một vùng hỏng |

:::tradeoff[Rollback hay sửa tiến (fix forward)]{level=senior}
Rollback nhanh, đã được thử, nên là mặc định. Fix forward chỉ khi rollback không an toàn hoặc bản vá rất nhỏ và chắc; giá là deploy vội, dễ thêm sự cố thứ hai.
:::

::::deep[Chi tiết mitigate và fix forward]
- Rollback cần migration tương thích ngược ([expand/contract](/posts/chien-luoc-deploy-rolling-blue-green-canary)).
- Scale out dùng khi thiếu tài nguyên thật; vô ích cả khi nghẽn ở downstream.
- Cắt tải: rate limit, tắt tính năng phụ, trả 503 sớm ([rate limiting](/posts/rate-limiting-thuat-toan-va-redis)).
- Failover chỉ được khi bên còn lại đủ sức gánh.
- Rollback "đã được thử" vì bản cũ chạy ổn hôm qua.
- Rollback không an toàn khi migration đã xoá cột hoặc dữ liệu đã đổi định dạng. Fix forward thường kèm review sơ sài.
- Vì vậy mỗi bản deploy nên rollback được bằng một nút bấm.
::::

## 5. Giao tiếp trong sự cố

**Ý chính:** người ngoài cần ba điều: người dùng bị gì, đang làm gì, khi nào có tin tiếp; im lặng bị hiểu là không ai xử lý.

```text
[SEV2] Thanh toán thẻ lỗi một phần - ĐANG XỬ LÝ
Ảnh hưởng: ~30% giao dịch thẻ lỗi từ 14:05. Ví điện tử bình thường.
Đang làm: đã rollback bản 14:00, đang theo dõi tỉ lệ lỗi.
IC: @an  Comms: @binh  Kênh: #inc-payment
Cập nhật tiếp: 14:45

[SEV2] Thanh toán thẻ - ĐÃ PHỤC HỒI
Lỗi về mức bình thường từ 14:38 sau rollback. Ảnh hưởng 14:05–14:38,
không bị trừ tiền hai lần. Tiếp theo: đối soát, postmortem trong 5 ngày làm việc.
```

Cập nhật đúng nhịp kể cả khi "chưa có gì mới"; status page nói ảnh hưởng, thời gian, không nêu service nội bộ.

## 6. Debug production từng bước

**Ý chính:** từ rộng tới hẹp: thay đổi gần đây, metric (**ở đâu, từ lúc nào**), log (**lỗi gì**), trace (**chậm ở bước nào**).

```mermaid
flowchart TD
  A["Triệu chứng: 5xx, p99 tăng"] --> B{"Có gì vừa thay đổi?"}
  B -->|"deploy, config, flag"| R[Đảo ngược thay đổi]
  B -->|không rõ| C["Metric RED: endpoint, pod, từ lúc nào"]
  C --> D["Metric USE: CPU, heap, pool, disk, downstream"]
  D --> E["Log: lỗi gì"]
  E --> F["Trace: chậm ở span nào"]
  F --> G["Một giả thuyết, một kiểm chứng"]
```

Đừng thử ba thay đổi cùng lúc: mỗi lần một giả thuyết.

::::deep[Lệnh hay dùng với service Java trên Kubernetes]
```bash
kubectl describe pod <pod>                    # Last State: OOMKilled, Exit Code 137, sự kiện probe
kubectl logs <pod> --previous                 # log của container trước khi restart
kubectl top pod                               # CPU/memory thực tế (cần metrics-server)
kubectl exec <pod> -- jcmd 1 Thread.print     # thread dump: thread BLOCKED, chờ pool
kubectl exec <pod> -- jcmd 1 GC.heap_info
kubectl exec <pod> -- df -h
curl -s localhost:8080/actuator/metrics/hikaricp.connections.pending
```
Lấy thread dump 2–3 lần cách nhau vài giây: thread đứng yên ở cùng chỗ qua các lần là chỗ nghẽn. Lưu bằng chứng **trước** khi restart. Các lệnh này chưa chạy trong bài (máy viết bài không có cluster).

| # | Bước | Làm gì |
| --- | --- | --- |
| 1 | Thay đổi gần đây | deploy, config, flag, migration, traffic bất thường, downstream |
| 2 | Metric | **RED** (Rate, Errors, Duration) theo endpoint, rồi **USE** (Utilization, Saturation, Errors) cho tài nguyên; tìm thứ đổi cùng lúc với triệu chứng |
| 3 | Log | lọc theo khung giờ, nhóm theo exception, đọc `Caused by` cuối ([log và stack trace](/posts/loi-thuong-gap-spring-boot-va-cach-debug)) |
| 4 | Trace | vài trace chậm/lỗi: span nào chiếm thời gian, query, downstream hay chờ pool ([distributed tracing](/posts/distributed-tracing-opentelemetry)) |
| 5 | Giả thuyết | một câu ("pool cạn vì query mới chậm") và một cách kiểm chứng |
::::

## 7. Tám mẫu sự cố backend hay gặp

**Ý chính:** phần lớn sự cố rơi vào vài mẫu quen; nhận ra tín hiệu là biết việc làm đầu tiên.

| Mẫu | Tín hiệu | Việc đầu tiên |
| --- | --- | --- |
| Cạn connection pool | `Connection is not available`; `active = max`, `pending > 0` | tìm chỗ giữ lâu; rollback nếu sau deploy |
| Query chậm sau deploy | p99, CPU DB tăng đúng giờ deploy | rollback |
| Cache stampede | key nóng hết hạn, DB vọt | bật lại cache, chặn tải vào DB |
| Retry storm | gọi downstream gấp nhiều lần traffic thật | giảm retry, mở circuit breaker |
| Rò bộ nhớ / OOMKilled | heap sau GC tăng dần; `OOMKilled`, exit 137 | heap dump rồi restart |
| Ổ đĩa đầy | `No space left on device` | dọn log, `lsof +L1` |
| Chứng chỉ hết hạn | lỗi TLS hàng loạt cùng lúc | gia hạn, reload |
| Lỗi giờ / múi giờ | lỗi lúc nửa đêm, cuối tháng | dừng job sai, sửa dữ liệu |

:::pitfall[Restart trước khi lấy bằng chứng]{level=mid}
Restart xoá heap, thread dump, trạng thái pool. Tách một pod lỗi khỏi load balancer, lấy bằng chứng, rồi mới restart phần còn lại.
:::

::::deep[Chi tiết từng mẫu: cách phân biệt và bằng chứng]
- **Cạn pool:** phân biệt "pool nhỏ" với "connection bị giữ lâu". `hikaricp.connections.usage` (thời gian giữ) tăng thì lỗi ở query/transaction, tăng `maximumPoolSize` chỉ dồn tải lên DB. `leakDetectionThreshold` log stack trace của chỗ mượn quá lâu. Sửa gốc: query nhanh, không gọi HTTP trong transaction ([HikariCP](/posts/connection-pool-hikaricp)).
- **Query chậm:** câu mới thiếu index, N+1 ([N+1](/posts/jpa-persistence-context-va-n-plus-1)), plan đổi sau khi thống kê cập nhật, hoặc một transaction mở lâu làm mọi câu đọc chậm dần ([MVCC](/posts/transaction-ben-trong-mvcc-undo-log)). Sửa gốc: xem plan trước khi merge ([EXPLAIN](/posts/explain-analyze-postgres-thuc-hanh)).
- **Cache stampede:** DB vọt cùng lúc cache miss. Sửa gốc: single-flight, TTL ngẫu nhiên ([sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration)).
- **Retry storm:** ba tầng, mỗi tầng 1 lần gọi + 3 lần retry, thì một request thành tới 4 × 4 × 4 = 64 lời gọi xuống tầng cuối, đúng lúc nó yếu nhất. Sửa gốc: retry một tầng, backoff + jitter, budget ([retry](/posts/timeout-retry-va-circuit-breaker)).
- **OOM có hai kiểu.** JVM hết heap ném `OutOfMemoryError`; với `-XX:+ExitOnOutOfMemoryError` process thoát mã 3 (mình chạy một "cache" không giới hạn với `-Xmx64m`: `Terminating due to java.lang.OutOfMemoryError: Java heap space`, exit=3). Cgroup giết container vì vượt memory limit là SIGKILL, mã 128 + 9 = **137** (thử `kill -9` một process: exit=137), không có stack trace; thường do phần ngoài heap (metaspace, thread stack, direct buffer). Có thể tăng limit tạm sau khi lấy heap dump. Sửa gốc: tìm chỗ giữ tham chiếu ([JVM trong container](/posts/bo-nho-ao-page-cache-va-jvm)).
- **Ổ đầy:** `df` đầy mà `du` không thấy thì có file đã `rm` nhưng còn mở; truncate hoặc restart process. Kiểm tra cả `df -i` (hết inode). Sửa gốc: log rotation, alert ở 80%.
- **Chứng chỉ:** `openssl s_client -connect host:443 -servername host </dev/null | openssl x509 -noout -enddate`; thêm `-checkend 2592000` để có exit code 0/1 cho "còn ≥ 30 ngày" (đã chạy với example.com). Theo ballot SC-081 của CA/Browser Forum, hạn tối đa của chứng chỉ TLS công khai giảm dần (200 ngày từ 3/2026, 47 ngày từ 2029), nên gia hạn tay không còn khả thi. Nhớ cả chứng chỉ nội bộ (mTLS, truststore). Sửa gốc: tự gia hạn + alert trước 30 ngày ([TLS](/posts/mang-may-tinh-cho-backend-tcp-dns-tls)).
- **Giờ:** lỗi gắn với đồng hồ chứ không với traffic. `LocalDate.now()` trong container UTC trả "hôm qua" cho người dùng Việt Nam trước 7h sáng; job chạy hai lần hoặc bị bỏ qua khi đổi giờ mùa hè. Triệu chứng hay gặp: số liệu lệch 7 tiếng. Sửa gốc: lưu `Instant`, truyền `Clock` ([timezone](/posts/datetime-timezone-cho-backend)).
- **Restart** vẫn là cách mitigate hợp lệ, nhưng restart vội thì sự cố quay lại mà không ai biết vì sao. Có nhiều pod thì lấy thread dump/heap dump/log từ pod đã tách ra.
::::

## 8. Postmortem blameless

**Ý chính:** ghi chuyện gì xảy ra, vì sao hệ thống cho phép, làm gì để không lặp lại; hỏi quy trình, công cụ nào để lỗi lọt qua.

"Kỹ sư A chạy nhầm lệnh" không sửa được gì; "lệnh xoá production không cần xác nhận" thì sửa được. Viết cho mọi SEV1/SEV2 và near miss.

```markdown
# Postmortem: <tiêu đề> (SEV<n>, <ngày>)
## Tóm tắt         2–3 câu: chuyện gì, ảnh hưởng, khắc phục thế nào
## Ảnh hưởng       ai, bao nhiêu, bao lâu, mất gì (đơn, tiền, SLO)
## Dòng thời gian  giờ (có múi giờ) | sự kiện
## Nguyên nhân     chuỗi nguyên nhân (5 Whys), các yếu tố góp phần
## Phát hiện       ai/cái gì phát hiện; vì sao alert không bắt sớm hơn
## Làm tốt / chưa tốt / may mắn
## Action item     việc | loại | owner | hạn | ticket
```

Phần "may mắn" quan trọng: "may là xảy ra giờ hành chính" là lỗ hổng chờ lần sau. Thường có **nhiều** yếu tố góp phần, không phải một "root cause" ([giải quyết vấn đề](/posts/giai-quyet-van-de-va-trade-off)).

::::deep[Vì sao blameless]
- "Blameless" (không đổ lỗi) giả định mọi người đã làm điều hợp lý với thông tin họ có.
- Bị phạt khi nói thật thì người ta giấu chi tiết.
- Near miss là lần suýt thành sự cố lớn.
- Đào nguyên nhân bằng 5 Whys và causal diagram như trong bài giải quyết vấn đề.
::::

::::deep[Ví dụ postmortem (giả định, số liệu minh hoạ)]
**Postmortem: API đặt hàng trả 503 sau deploy (SEV2)**

**Tóm tắt:** bản deploy 14:00 thêm bộ lọc "đơn theo mã giảm giá" vào trang lịch sử đơn. Query mới quét cả bảng `orders`, giữ connection lâu, làm cạn pool mà API đặt hàng dùng chung. Rollback lúc 14:36 khắc phục.

**Ảnh hưởng:** 14:05–14:38 (33 phút), khoảng 40% request đặt hàng lỗi; không có đơn trùng.

| Giờ (UTC+7) | Sự kiện |
| --- | --- |
| 14:00 | Deploy v2.31 hoàn tất |
| 14:05 | 5xx của `/orders` bắt đầu tăng |
| 14:12 | CSKH báo khách không đặt được hàng (alert chưa kêu) |
| 14:15 | On-call khai báo SEV2, làm IC |
| 14:20 | Dashboard: `pending` 40+, `active = max = 20` |
| 14:28 | Trace: span `findByCoupon` 8–12 s; đề xuất tăng pool lên 50, IC từ chối (DB CPU 90%) |
| 14:31 | IC quyết định rollback; 14:36 xong, 14:38 lỗi về bình thường |

**5 Whys:**

- Đặt hàng lỗi vì không lấy được connection.
- → Pool cạn vì query lịch sử đơn chạy 8–12 s.
- → Lọc theo `coupon_code` không có index, quét 30 triệu dòng.
- → Staging chỉ có 5.000 dòng, không ai xem `EXPLAIN`.
- → Trang phụ và đặt hàng dùng chung một pool, không có statement timeout.

**Làm tốt:** rollback một lệnh; IC từ chối tăng pool. **Chưa tốt:** alert kêu sau CSKH 7 phút; 16 phút từ lúc thấy pool cạn tới lúc rollback. **May mắn:** không trùng đợt khuyến mãi.

| Action item | Loại | Owner | Hạn |
| --- | --- | --- | --- |
| `statement_timeout` 2 s cho role đọc của API | chặn | @an | 1 tuần |
| Tách pool cho truy vấn lịch sử/báo cáo | chặn | @binh | 2 tuần |
| CI chạy `EXPLAIN` trên dữ liệu cỡ production, fail nếu Seq Scan bảng > 1 triệu dòng | tự động | @chi | 3 tuần |
| Alert theo SLO burn rate cho `/orders` | phát hiện | @dung | 1 tuần |
| Runbook "pool cạn": khi nào rollback ngay | quy trình | @an | 1 tuần |
::::

## 9. Action item thật sự ngăn tái diễn

**Ý chính:** action item tốt thay đổi hệ thống, không thay đổi lời hứa của con người.

Ưu tiên: loại bỏ → tự động chặn → phát hiện sớm → giảm thiệt hại → tài liệu, đào tạo.

| Action item yếu | Action item tốt |
| --- | --- |
| "Cẩn thận hơn khi viết query" | "CI fail nếu query mới quét toàn bảng lớn" |
| "Cải thiện monitoring" | "Alert khi `hikaricp.connections.pending > 0` quá 2 phút" |
| "Theo dõi chứng chỉ" | "Job hằng ngày `openssl -checkend` mọi domain, alert dưới 30 ngày" |

15 action item thường không xong cái nào: chọn 3–5 việc lớn nhất.

:::pitfall[Action item "con người sẽ cẩn thận hơn"]{level=senior}
"Nhắc team double-check" không đổi gì; lỗi con người lọt tới production nghĩa là thiếu rào chắn tự động.
:::

::::deep[Theo dõi action item]
- Theo dõi tỉ lệ hoàn thành; chọn theo tác động lớn nhất.
- Mỗi việc có owner, hạn, ticket, và được theo dõi tới khi xong.
- Sự cố lặp lại vì action item chưa làm là quy trình hỏng, không phải xui.
- Lần sau một người khác, mệt hơn, vội hơn, mắc đúng lỗi đó; "nhắc team double-check trước khi deploy" vì thế vô ích. Chỉ dùng "đào tạo" khi không có cách kỹ thuật.
::::

## 10. On-call bền vững

**Ý chính:** on-call chỉ bền khi alert ít và đáng tin; alert không cần hành động dạy người trực bỏ qua alert.

| Nguyên tắc | Cụ thể |
| --- | --- |
| Alert theo triệu chứng | lỗi, latency so với SLO, không "CPU > 80%" |
| Mỗi alert một runbook | ý nghĩa, dashboard, việc đầu tiên, khi nào leo thang |
| Giới hạn tải | tối đa khoảng 2 sự cố mỗi ca 12 giờ |
| Quyền mitigate | rollback, tắt flag không cần xin phép |

::::deep[Chi tiết on-call]
- Mỗi alert phải nghĩa là "người dùng đang hoặc sắp bị ảnh hưởng, cần người làm gì đó ngay".
- Quyền mitigate nghĩa là không cần xin phép lúc 2 giờ sáng.
- Alert kêu mà không ai làm gì thì sửa ngưỡng hoặc xoá.
- Mức 2 sự cố mỗi ca là mục tiêu của sách SRE của Google; vượt thường xuyên thì đầu tư vào độ ổn định, không thêm người trực.
- Bàn giao ca rõ ràng, gồm sự cố đang mở và thay đổi rủi ro sắp tới.
::::

## Bài tập

### Bài 1: Đọc tín hiệu và chọn việc làm đầu tiên

**Đề:** 14:02 deploy xong. 14:06: p99 `/checkout` từ 180 ms lên 4 s, 5xx 15%. `hikaricp.connections.active = 30 = max`, `pending = 60`. CPU DB 95%, CPU pod 20%. Bạn là IC: SEV mấy, việc đầu tiên, và hai đề xuất bạn sẽ từ chối?

### Bài 2: Viết lại action item

**Đề:** postmortem sự cố chứng chỉ hết hạn có ba action item: "Nhớ gia hạn chứng chỉ", "Thêm monitoring", "Viết tài liệu". Viết lại cho tốt.

::::deep[Lời giải Bài 1 và Bài 2]
**Bài 1:**
- **SEV1** (checkout là luồng ra tiền), hạ sau nếu thấy ít người bị.
- Khớp mẫu "query chậm sau deploy dẫn tới cạn pool": pool đầy có người chờ, DB CPU cao còn pod CPU thấp, bắt đầu 4 phút sau deploy.
- **Việc đầu tiên:** rollback bản 14:02; song song một người lấy query chạy lâu (`pg_stat_activity` sắp theo `now() - query_start`) và vài trace chậm làm bằng chứng.
- **Từ chối:** (1) tăng `maximumPoolSize` lên 100: DB đã 95% CPU, thêm connection là thêm query đồng thời. (2) Scale thêm pod: pod không phải chỗ nghẽn, pod mới còn mở thêm connection vào DB. Hoãn luôn "tìm ra query nào rồi mới quyết": rollback trước.

**Bài 2:**

| Việc | Loại | Owner | Hạn |
| --- | --- | --- | --- |
| Chuyển mọi chứng chỉ công khai sang tự gia hạn (ACME/cert-manager) | loại bỏ | @ops-lead | 2 tuần |
| Job hằng ngày kiểm tra hạn mọi endpoint TLS (cả nội bộ, truststore), alert ở 30 và 7 ngày | phát hiện | @sre | 1 tuần |
| Runbook "chứng chỉ hết hạn": gia hạn khẩn, reload không downtime, client nào pin chứng chỉ | giảm thiệt hại | @sre | 1 tuần |

"Viết tài liệu" thành runbook cụ thể; "nhớ gia hạn" bị thay bằng việc loại bỏ thao tác tay.
::::

## Ghi nhớ

- [ ] Kể được năm bước của vòng đời sự cố và đầu ra mỗi bước.
- [ ] Biết vì sao IC không tự debug.
- [ ] Mitigate trước, tìm nguyên nhân sau; chưa chắc thì khai SEV cao.
- [ ] Debug theo thứ tự: thay đổi gần đây → metric → log → trace; lấy bằng chứng trước khi restart.
- [ ] Phân biệt cạn pool với pool nhỏ, OOM của JVM với OOMKilled.
- [ ] Action item có owner, hạn, thuộc loại "loại bỏ" hoặc "tự động chặn".

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| incident commander | /ˈɪnsɪdənt kəˈmændər/ | người điều phối sự cố | "As incident commander, I coordinate instead of debugging." |
| mitigate | /ˈmɪtɪɡeɪt/ | giảm thiệt hại | "We mitigated first by rolling back, then looked for the cause." |
| shed load | /ʃed loʊd/ | cắt bớt tải | "We shed load by turning off recommendations." |
| blameless | /ˈbleɪmləs/ | không đổ lỗi | "A blameless postmortem asks what let the mistake through." |
| contributing factor | /kənˈtrɪbjətɪŋ ˈfæktər/ | yếu tố góp phần | "The missing index was one contributing factor; the shared pool was another." |
| action item | /ˈækʃən ˈaɪtəm/ | việc cần làm | "Every action item has an owner and a due date." |
| runbook | /ˈrʌnbʊk/ | sổ tay xử lý | "Each alert links to a runbook." |
| alert fatigue | /əˈlɝːt fəˈtiːɡ/ | mệt mỏi vì alert | "Non-actionable alerts cause alert fatigue." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
