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

Lúc 2 giờ sáng, API trả 503 và năm người cùng mở dashboard, mỗi người thử một giả thuyết, không ai báo cho khách hàng. Bài này là quy trình để không rơi vào cảnh đó: ai làm gì, làm gì trước, nói gì với ai, debug theo thứ tự nào, và viết postmortem sao cho lỗi không lặp lại. Phần cuối là tám mẫu sự cố backend hay gặp, mỗi mẫu có tín hiệu, việc làm đầu tiên và cách sửa gốc.

:::summary
- Vòng đời: phát hiện → phân loại (SEV) → **giảm thiệt hại** → khắc phục gốc → rút kinh nghiệm. Đo bằng thời gian phát hiện và thời gian phục hồi.
- Bẫy số 1: đi tìm nguyên nhân gốc trong khi người dùng vẫn đang lỗi. Mitigate trước: rollback, tắt feature flag, scale, cắt bớt tải.
- Ba vai trò tách bạch: incident commander điều phối (không tự debug), comms lo thông báo, ops/chuyên gia làm kỹ thuật.
- Debug theo thứ tự: cái gì vừa thay đổi → metric (ở đâu, từ lúc nào) → log (lỗi gì) → trace (chậm ở bước nào).
- Mỗi mẫu sự cố có "chữ ký" riêng: pool cạn thì `active = max` và có người chờ; OOMKilled thì exit code 137; ổ đầy mà `du` không thấy thì có file đã xoá còn mở.
- Postmortem blameless hỏi "hệ thống nào cho phép lỗi này", không hỏi "ai làm". Action item phải có owner, hạn và ưu tiên loại bỏ/tự động chặn hơn "cẩn thận hơn".

**Hình dung:** đội cứu hoả: chỉ huy đứng ngoài nhìn toàn cảnh, một người báo tin, đội còn lại dập lửa; điều tra nguyên nhân cháy làm sau khi lửa tắt.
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

## 1. Vòng đời một sự cố

**Ý chính:** một sự cố đi qua năm bước, mỗi bước có một câu hỏi riêng. Bỏ sót bước nào thì sự cố kéo dài hoặc lặp lại: không phân loại thì phản ứng sai cỡ, không mitigate thì người dùng chịu lâu, không rút kinh nghiệm thì tháng sau gặp lại.

| Bước | Câu hỏi | Đầu ra |
| --- | --- | --- |
| Phát hiện (detect) | Có gì đang sai với người dùng? | alert hoặc báo cáo, mở kênh sự cố |
| Phân loại (triage) | Nặng cỡ nào, ảnh hưởng ai? | mức SEV, IC được chỉ định |
| Giảm thiệt hại (mitigate) | Làm sao để người dùng hết lỗi **ngay**? | dịch vụ phục hồi, có thể chưa biết gốc |
| Khắc phục (resolve) | Sửa gốc thế nào? | bản vá, dọn dữ liệu sai |
| Rút kinh nghiệm (learn) | Vì sao hệ thống cho phép chuyện này? | postmortem, action item |

Hai con số hay dùng: **MTTD** (thời gian từ lúc lỗi bắt đầu tới lúc phát hiện) và **MTTR** (tới lúc phục hồi). Sự cố người dùng báo trước alert là dấu hiệu MTTD tệ, và chính nó đáng là một action item.

## 2. Mức độ nghiêm trọng (SEV)

**Ý chính:** SEV quyết định ai bị gọi dậy, thông báo cho ai và nhịp cập nhật bao lâu một lần. Mỗi công ty tự định nghĩa; điều quan trọng là tiêu chí viết bằng ảnh hưởng tới người dùng, để người trực không phải cân nhắc lúc 2 giờ sáng.

Ví dụ một bảng (tự đặt, chỉnh theo công ty):

| Mức | Tiêu chí ví dụ | Phản ứng |
| --- | --- | --- |
| SEV1 | Chức năng chính ngừng cho đa số người dùng, mất tiền hoặc rò dữ liệu | Gọi ngay IC + on-call các team liên quan, cập nhật 30 phút một lần, báo lãnh đạo |
| SEV2 | Chức năng chính lỗi một phần (một vùng, một phương thức thanh toán), có cách tạm | On-call + IC, cập nhật mỗi giờ |
| SEV3 | Chức năng phụ lỗi, ít người bị | On-call xử lý trong giờ làm |
| SEV4 | Không ai bị ảnh hưởng ngay (cảnh báo sớm, rủi ro) | Ticket |

:::til[Khai báo cao rồi hạ xuống rẻ hơn khai báo thấp rồi nâng lên]{level=mid}
Khi chưa chắc, chọn mức cao hơn. Hạ SEV2 xuống SEV3 sau 10 phút chỉ tốn vài tin nhắn. Khai báo SEV3 cho một sự cố thực ra là SEV1 thì mất 30 phút đầu, đúng lúc thiệt hại lớn nhất, vì không đủ người và không ai báo khách hàng.
:::

## 3. Vai trò khi xử lý sự cố

**Ý chính:** tách người điều phối khỏi người sửa. Incident commander (IC) giữ bức tranh chung và ra quyết định; comms lo mọi thông báo; ops/chuyên gia làm kỹ thuật. Một người vừa debug vừa trả lời sếp vừa cập nhật status page sẽ làm dở cả ba.

Mô hình này lấy từ Incident Command System của cứu hộ, được sách SRE của Google phổ biến cho phần mềm.

- **Incident commander:** chỉ định vai trò, chọn hướng mitigate, quyết định rollback, ghi nhận ai đang làm gì, gọi thêm người, tuyên bố kết thúc. IC **không** tự gõ lệnh debug; nếu IC buộc phải nhảy vào, giao lại vai IC cho người khác một cách rõ ràng.
- **Comms:** viết thông báo nội bộ và cho khách hàng theo nhịp đã định, chặn các câu hỏi "có ai biết gì không" khỏi kênh kỹ thuật.
- **Ops / chuyên gia:** làm việc kỹ thuật, báo lại cho IC trước khi làm thao tác nguy hiểm.
- **Scribe (người ghi chép):** ghi dòng thời gian (giờ, ai, làm gì, thấy gì). Đây là nguyên liệu chính của postmortem.

Sự cố nhỏ thì một người kiêm nhiều vai, nhưng vẫn nói rõ "mình đang là IC".

:::pitfall[Mọi người cùng debug, không ai điều phối]{level=senior}
Năm kỹ sư giỏi cùng nhảy vào: hai người cùng restart một service, một người rollback trong khi người khác đang deploy bản vá, không ai báo khách hàng. Kết quả là sự cố dài hơn và không ai dựng lại được chuyện gì đã xảy ra. Quy tắc: thao tác thay đổi production phải được IC đồng ý và ghi lại trong kênh sự cố.
:::

## 4. Mitigate trước, tìm nguyên nhân sau

**Ý chính:** mục tiêu đầu tiên là người dùng hết lỗi, không phải hiểu lỗi. Nếu sự cố bắt đầu ngay sau một thay đổi, đảo ngược thay đổi đó trước khi điều tra. Hiểu nguyên nhân để dành cho lúc hệ thống đã ổn.

Menu mitigate, xếp theo thứ tự thường thử:

| Cách | Dùng khi | Lưu ý |
| --- | --- | --- |
| Rollback bản deploy | lỗi bắt đầu sau deploy | migration DB phải tương thích ngược ([expand/contract](/posts/chien-luoc-deploy-rolling-blue-green-canary)) |
| Tắt feature flag | tính năng mới gây lỗi | nhanh nhất nếu có sẵn kill switch |
| Revert config | lỗi sau đổi config | config cũng phải có lịch sử như code |
| Scale out | thiếu tài nguyên, tải tăng thật | vô ích nếu nghẽn ở DB hay downstream |
| Cắt tải (shed load) | quá tải | rate limit, tắt tính năng phụ, trả 503 sớm ([rate limiting](/posts/rate-limiting-thuat-toan-va-redis)) |
| Failover / drain node | một node, một vùng hỏng | kiểm tra bên còn lại đủ sức gánh |
| Chặn client gây hại | một tenant/bot làm quá tải | chặn theo key, IP |

:::tradeoff[Rollback hay sửa tiến (fix forward)]{level=senior}
Rollback thường nhanh và đã được thử (bản cũ chạy ổn hôm qua), nên là mặc định. Fix forward chỉ hợp khi rollback không an toàn (migration đã xoá cột, dữ liệu đã ghi theo định dạng mới) hoặc bản vá rất nhỏ và chắc. Cái giá của fix forward: deploy vội lúc căng thẳng, không qua review kỹ, dễ thêm sự cố thứ hai. Vì vậy mỗi bản deploy nên được thiết kế để rollback được, và rollback nên là một nút bấm, không phải một quy trình nhớ trong đầu.
:::

## 5. Giao tiếp trong sự cố

**Ý chính:** người ngoài kênh kỹ thuật cần ba điều: chuyện gì đang xảy ra với người dùng, đang làm gì, và khi nào có tin tiếp. Cập nhật đúng nhịp đã hứa, kể cả khi "chưa có gì mới", vì im lặng bị hiểu là không ai đang xử lý.

```text
[SEV2] Thanh toán thẻ lỗi một phần - ĐANG XỬ LÝ
Ảnh hưởng: ~30% giao dịch thẻ lỗi từ 14:05. Ví điện tử bình thường.
Đang làm: đã rollback bản 14:00, đang theo dõi tỉ lệ lỗi.
IC: @an  Comms: @binh  Kênh: #inc-2026-11-18-payment
Cập nhật tiếp: 14:45
```

```text
[SEV2] Thanh toán thẻ - ĐÃ PHỤC HỒI
Tỉ lệ lỗi về mức bình thường từ 14:38 sau khi rollback.
Ảnh hưởng: 14:05–14:38, ~1.200 giao dịch lỗi, không bị trừ tiền hai lần.
Tiếp theo: đối soát giao dịch lỗi, postmortem trong 5 ngày làm việc.
```

Thông báo cho khách hàng (status page) nói về ảnh hưởng và thời gian, không nói tên service nội bộ hay đổ lỗi cho nhà cung cấp.

## 6. Debug production từng bước

**Ý chính:** đi từ rộng tới hẹp, từ triệu chứng tới vị trí. Đầu tiên hỏi cái gì vừa thay đổi; sau đó dùng metric để biết **ở đâu và từ lúc nào**, log để biết **lỗi gì**, trace để biết **chậm ở bước nào**.

```mermaid
flowchart TD
  A["Triệu chứng: lỗi 5xx, p99 tăng"] --> B{"Có gì vừa thay đổi?"}
  B -->|"deploy, config, flag"| R[Đảo ngược thay đổi]
  B -->|không rõ| C["Metric: endpoint nào, pod nào, từ lúc nào"]
  C --> D["Metric tài nguyên: CPU, heap, pool, disk, downstream"]
  D --> E["Log: lỗi gì, ở dòng nào"]
  E --> F["Trace: request chậm ở span nào"]
  F --> G[Giả thuyết + kiểm chứng]
```

1. **Thay đổi gần đây.** Deploy, config, feature flag, migration, traffic bất thường (chiến dịch marketing), downstream đổi (nhà cung cấp, chứng chỉ). Phần lớn sự cố bắt đầu từ một thay đổi.
2. **Metric theo RED** (Rate, Errors, Duration) cho từng endpoint, rồi **USE** (Utilization, Saturation, Errors) cho tài nguyên: CPU, heap và GC, connection pool, thread pool, disk, mạng. Tìm thứ thay đổi cùng lúc với triệu chứng.
3. **Log.** Lọc theo khung giờ và mức ERROR, nhóm theo loại exception. Đọc dòng `Caused by` cuối cùng ([đọc log và stack trace](/posts/loi-thuong-gap-spring-boot-va-cach-debug)).
4. **Trace.** Lấy vài trace chậm hoặc lỗi, xem span nào chiếm thời gian: query DB, gọi downstream, hay chờ pool ([distributed tracing](/posts/distributed-tracing-opentelemetry)).
5. **Giả thuyết.** Viết ra một câu ("pool cạn vì query mới chậm") và một cách kiểm chứng. Đừng thử ba thay đổi cùng lúc.

::::deep[Lệnh hay dùng khi debug một service Java trên Kubernetes]
```bash
kubectl get pods -o wide                         # restart count, node
kubectl describe pod <pod>                       # Last State: OOMKilled, Exit Code 137, sự kiện probe
kubectl logs <pod> --previous                    # log của container trước khi restart
kubectl top pod                                  # CPU/memory thực tế (cần metrics-server)
kubectl exec <pod> -- jcmd 1 Thread.print        # thread dump: tìm thread BLOCKED, chờ pool
kubectl exec <pod> -- jcmd 1 GC.heap_info        # heap đang dùng
kubectl exec <pod> -- df -h                      # ổ đầy
curl -s localhost:8080/actuator/metrics/hikaricp.connections.pending
```
Lấy thread dump 2–3 lần cách nhau vài giây: thread nào đứng yên ở cùng một chỗ qua các lần là chỗ nghẽn. Lưu bằng chứng (thread dump, heap dump, log) **trước** khi restart, vì restart xoá chúng.
::::

## 7. Tám mẫu sự cố backend hay gặp

**Ý chính:** phần lớn sự cố backend rơi vào vài mẫu quen, mỗi mẫu có tín hiệu nhận ra được trong vài phút. Nhận ra mẫu thì biết ngay việc làm đầu tiên, rồi mới đi tìm cách sửa gốc.

| Mẫu | Tín hiệu | Việc làm đầu tiên | Sửa gốc |
| --- | --- | --- | --- |
| Cạn connection pool | `Connection is not available, request timed out`; `active = max`, `pending > 0` | tìm query/transaction giữ connection lâu; rollback nếu sau deploy | query nhanh hơn, không gọi HTTP trong `@Transactional`, timeout ([HikariCP](/posts/connection-pool-hikaricp)) |
| Query chậm sau deploy | p99 tăng đúng giờ deploy, CPU DB tăng, slow query log có câu mới | rollback; hoặc tạo index `CONCURRENTLY` nếu chắc | review plan trước khi merge ([EXPLAIN ANALYZE](/posts/explain-analyze-postgres-thuc-hanh)) |
| Cache stampede | key nóng hết hạn, DB tăng vọt cùng lúc cache miss tăng | bật lại cache, giới hạn tải vào DB | lock/single-flight, TTL ngẫu nhiên ([sự cố cache](/posts/su-co-cache-avalanche-breakdown-penetration)) |
| Retry storm | downstream chậm, số request tới nó tăng gấp nhiều lần traffic thật | tắt/giảm retry, mở circuit breaker, cắt tải | retry có ngân sách, backoff + jitter, chỉ retry ở một tầng ([timeout và retry](/posts/timeout-retry-va-circuit-breaker)) |
| Rò bộ nhớ / OOMKilled | heap sau GC tăng dần; pod restart, `OOMKilled`, exit code 137 | lấy heap dump trước khi restart, tăng limit tạm | tìm object giữ tham chiếu; chỉnh heap theo limit ([JVM trong container](/posts/bo-nho-ao-page-cache-va-jvm)) |
| Ổ đĩa đầy | `No space left on device`, ghi log/DB lỗi | dọn log cũ, `lsof +L1` tìm file xoá còn mở | log rotation, alert ở 80% ([file system](/posts/linux-file-system-va-shell)) |
| Chứng chỉ hết hạn | lỗi TLS hàng loạt đúng một thời điểm (`certificate expired`) | gia hạn và reload | tự động gia hạn + alert trước 30 ngày ([TLS](/posts/mang-may-tinh-cho-backend-tcp-dns-tls)) |
| Lỗi giờ / múi giờ | lỗi đúng nửa đêm, cuối tháng, đổi giờ mùa hè; số liệu lệch 7 tiếng | dừng job sai, sửa dữ liệu bị ghi sai | lưu UTC/`Instant`, truyền `Clock`, test ranh giới ([timezone](/posts/datetime-timezone-cho-backend)) |

::::deep[Chi tiết từng mẫu: phân biệt và bằng chứng]
- **Cạn pool:** phân biệt "pool quá nhỏ" với "connection bị giữ lâu". Nếu `hikaricp.connections.usage` (thời gian giữ) tăng thì vấn đề là query hoặc transaction dài, tăng `maximumPoolSize` chỉ dồn tải lên DB. Bật `leakDetectionThreshold` để log stack trace của chỗ mượn quá lâu.
- **Query chậm sau deploy:** thủ phạm hay gặp là câu mới không có index, ORM sinh N+1 ([N+1](/posts/jpa-persistence-context-va-n-plus-1)), hoặc plan đổi sau khi thống kê cập nhật. Một transaction mở lâu cũng làm mọi câu đọc chậm dần ([MVCC](/posts/transaction-ben-trong-mvcc-undo-log)).
- **Retry storm:** ba tầng, mỗi tầng 1 lần gọi + 3 lần retry, thì một request của người dùng thành tới 4 × 4 × 4 = 64 lời gọi xuống tầng cuối. Downstream vừa chậm lại thì bị đè tới chết, và không tự hồi được khi traffic thật giảm.
- **OOM:** có hai kiểu khác nhau. JVM hết heap ném `OutOfMemoryError`; chạy với `-XX:+ExitOnOutOfMemoryError` thì process thoát với mã 3 (mình chạy thử một "cache" không giới hạn với `-Xmx64m`: `Terminating due to java.lang.OutOfMemoryError: Java heap space`, exit=3). Còn kernel/cgroup giết container vì vượt memory limit thì là SIGKILL, mã 128 + 9 = **137** (thử `kill -9` một process: exit=137), không có stack trace nào. Kiểu thứ hai thường do phần ngoài heap: metaspace, thread stack, direct buffer.
- **Ổ đầy:** `df` đầy mà `du` không thấy file lớn nghĩa là có file đã `rm` nhưng process còn mở; giải phóng bằng truncate hoặc restart process. Cũng kiểm tra `df -i` (hết inode vì quá nhiều file nhỏ).
- **Chứng chỉ:** kiểm tra hạn bằng `openssl s_client -connect host:443 -servername host </dev/null | openssl x509 -noout -enddate`; thêm `-checkend 2592000` để có exit code 0/1 cho "còn ≥ 30 ngày không" (đã chạy với example.com). Theo ballot SC-081 của CA/Browser Forum, thời hạn tối đa của chứng chỉ TLS công khai giảm dần (200 ngày từ 3/2026, xuống 47 ngày từ 2029), nên gia hạn bằng tay không còn khả thi. Đừng quên chứng chỉ nội bộ (mTLS, truststore của JVM).
- **Giờ:** dấu hiệu là lỗi gắn với giờ đồng hồ, không gắn với traffic. Job "chạy lúc 0h" theo múi giờ server, `LocalDate.now()` trong container UTC trả về ngày hôm qua của người dùng Việt Nam trước 7h sáng, hoặc job chạy hai lần/bị bỏ qua khi đổi giờ mùa hè.
::::

:::pitfall[Restart trước khi lấy bằng chứng]{level=mid}
Restart thường làm hết lỗi trong vài phút, nên là một cách mitigate hợp lệ. Nhưng nó xoá heap, thread dump và trạng thái pool, và sự cố sẽ quay lại mà không ai biết vì sao. Nếu có nhiều pod: tách một pod lỗi ra khỏi load balancer, lấy thread dump/heap dump/log, rồi mới restart phần còn lại.
:::

## 8. Postmortem blameless

**Ý chính:** postmortem là tài liệu ghi lại chuyện gì xảy ra, vì sao hệ thống cho phép nó, và làm gì để nó không lặp lại. "Blameless" (không đổ lỗi) nghĩa là giả định mọi người đã làm điều hợp lý với thông tin họ có lúc đó; câu hỏi là quy trình và công cụ nào đã để lỗi lọt qua.

Lý do thực dụng: nếu bị phạt khi nói thật, người ta giấu chi tiết, và postmortem mất đúng phần thông tin quý nhất. "Kỹ sư A chạy nhầm lệnh" không sửa được gì; "lệnh xoá production chạy được mà không cần xác nhận" thì sửa được.

Viết postmortem cho mọi SEV1/SEV2, và cho sự cố nhỏ nhưng lạ hoặc suýt thành lớn (near miss). Mẫu:

```markdown
# Postmortem: <tiêu đề ngắn> (SEV<n>, <ngày>)
Trạng thái: nháp | đã review   Tác giả: ...   IC: ...
## Tóm tắt         2–3 câu: chuyện gì, ảnh hưởng, đã khắc phục thế nào
## Ảnh hưởng       ai, bao nhiêu, bao lâu, mất gì (đơn hàng, tiền, SLO)
## Dòng thời gian  giờ (có múi giờ) | sự kiện | ai/hệ thống
## Nguyên nhân     chuỗi nguyên nhân (5 Whys), các yếu tố góp phần
## Phát hiện       ai/cái gì phát hiện, MTTD; vì sao alert không bắt sớm hơn
## Điều làm tốt / chưa tốt / may mắn
## Action item     việc | loại | owner | hạn | ticket
```

Phần "may mắn" quan trọng hơn vẻ ngoài: "may là sự cố xảy ra giờ hành chính" là một lỗ hổng đang chờ lần sau. Để đào nguyên nhân, dùng 5 Whys và causal diagram như trong bài [giải quyết vấn đề](/posts/giai-quyet-van-de-va-trade-off), và nhớ thường có **nhiều** nguyên nhân góp phần, không phải một "root cause" duy nhất.

::::deep[Ví dụ postmortem (giả định, số liệu minh hoạ)]
**Postmortem: API đặt hàng trả 503 sau deploy (SEV2, 2026-11-18)**

**Tóm tắt:** bản deploy 14:00 thêm bộ lọc "đơn theo mã giảm giá" vào trang lịch sử đơn. Câu query mới quét cả bảng `orders`, giữ connection lâu, làm cạn pool; API đặt hàng dùng chung pool nên trả 503. Rollback lúc 14:36 khắc phục.

**Ảnh hưởng:** 14:05–14:38 (33 phút), khoảng 40% request đặt hàng lỗi, ~1.200 đơn thất bại; không có đơn bị tạo trùng.

**Dòng thời gian (giờ Việt Nam, UTC+7):**

| Giờ | Sự kiện |
| --- | --- |
| 14:00 | Deploy v2.31 (rolling) hoàn tất |
| 14:05 | Tỉ lệ 5xx của `/orders` bắt đầu tăng |
| 14:12 | CSKH báo trên Slack: khách không đặt được hàng (alert chưa kêu) |
| 14:15 | On-call nhận, khai báo SEV2, tự làm IC |
| 14:20 | Dashboard: `hikaricp.connections.pending` 40+, `active = max = 20` |
| 14:28 | Trace: span `findByCoupon` 8–12 s; đồng nghiệp đề xuất tăng pool lên 50, IC từ chối (DB CPU đã 90%) |
| 14:31 | IC quyết định rollback |
| 14:36 | Rollback xong; 14:38 tỉ lệ lỗi về bình thường |

**Nguyên nhân (5 Whys):**
1. Vì sao đặt hàng lỗi? Không lấy được connection trong 30 s.
2. Vì sao pool cạn? Query lịch sử đơn mới chạy 8–12 s và chiếm connection.
3. Vì sao query chậm? Lọc theo `coupon_code` không có index, quét toàn bảng 30 triệu dòng.
4. Vì sao lọt qua review và test? Dữ liệu staging có 5.000 dòng, plan trông ổn; không ai xem `EXPLAIN`.
5. Vì sao một trang phụ làm sập đặt hàng? Cả hai dùng chung một pool, không có bulkhead hay statement timeout.

**Điều làm tốt:** rollback một lệnh, 5 phút. IC từ chối tăng pool (sẽ dồn thêm tải lên DB).
**Chưa tốt:** alert kêu sau CSKH 7 phút (ngưỡng 5xx > 10% trong 10 phút quá chậm). Mất 16 phút từ khi thấy pool cạn tới khi rollback.
**May mắn:** xảy ra giờ hành chính, không trùng đợt khuyến mãi.

**Action item:**

| Việc | Loại | Owner | Hạn |
| --- | --- | --- | --- |
| Đặt `statement_timeout` 2 s cho role của API đọc | chặn | @an | 25/11 |
| Tách pool cho truy vấn lịch sử/báo cáo khỏi pool đặt hàng | chặn | @binh | 02/12 |
| CI chạy `EXPLAIN` trên bản sao dữ liệu cỡ production cho migration/query mới, fail nếu Seq Scan trên bảng > 1 triệu dòng | tự động | @chi | 09/12 |
| Alert theo SLO burn rate cho `/orders` thay ngưỡng 10% / 10 phút | phát hiện | @dung | 25/11 |
| Runbook "pool cạn": nhìn gì, khi nào rollback ngay | quy trình | @an | 25/11 |
::::

## 9. Action item thật sự ngăn tái diễn

**Ý chính:** action item tốt thay đổi hệ thống, không thay đổi lời hứa của con người. Ưu tiên theo thứ tự: loại bỏ khả năng lỗi → tự động chặn → phát hiện nhanh hơn → giảm thiệt hại → tài liệu và đào tạo. Mỗi việc có owner, hạn, ticket, và được theo dõi tới khi xong.

| Action item yếu | Action item tốt |
| --- | --- |
| "Cẩn thận hơn khi viết query" | "CI fail nếu query mới quét toàn bảng lớn" |
| "Cải thiện monitoring" | "Alert khi `hikaricp.connections.pending > 0` quá 2 phút, gửi on-call" |
| "Review kỹ hơn migration" | "Migration xoá cột bị lint chặn nếu chưa qua bước contract" |
| "Theo dõi chứng chỉ" | "Job hằng ngày chạy `openssl -checkend` cho mọi domain, alert dưới 30 ngày" |
| "Đào tạo team về retry" | "Thư viện HTTP client nội bộ mặc định retry budget 10%, bỏ retry ở tầng giữa" |

Một postmortem có 15 action item thường không xong cái nào. Chọn 3–5 việc có tác động lớn nhất, và xem lại tỉ lệ hoàn thành action item hằng tháng. Sự cố lặp lại với action item chưa làm là tín hiệu quy trình hỏng, không phải xui.

:::pitfall[Action item "con người sẽ cẩn thận hơn"]{level=senior}
"Nhắc team double-check trước khi deploy" nghe có trách nhiệm nhưng không thay đổi gì: lần sau một người khác, mệt hơn, vội hơn, sẽ mắc đúng lỗi đó. Nếu một lỗi do con người lọt được tới production, câu hỏi là thiếu rào chắn tự động nào. Dùng "đào tạo" chỉ khi không có cách kỹ thuật, và kèm cách đo nó có tác dụng.
:::

## 10. On-call bền vững

**Ý chính:** on-call chỉ bền khi alert ít và đáng tin. Mỗi alert phải nghĩa là "người dùng đang hoặc sắp bị ảnh hưởng, và cần một người làm gì đó ngay"; alert không cần hành động là tiếng ồn dạy người trực bỏ qua alert.

- **Alert theo triệu chứng**, không theo nguyên nhân: tỉ lệ lỗi và latency so với SLO (burn rate), thay vì "CPU > 80%". CPU cao mà người dùng không sao thì không cần đánh thức ai.
- **Mỗi alert một runbook:** ý nghĩa, dashboard nào, việc làm đầu tiên, khi nào leo thang.
- **Dọn alert định kỳ:** alert kêu mà không ai làm gì thì sửa ngưỡng hoặc xoá.
- **Bàn giao ca:** sự cố đang mở, thay đổi rủi ro sắp tới, alert ồn.
- **Giới hạn tải:** sách SRE của Google đặt mục tiêu tối đa khoảng 2 sự cố mỗi ca trực 12 giờ, vì mỗi sự cố kèm điều tra và postmortem tốn nhiều giờ. Vượt thường xuyên thì phải đầu tư vào độ ổn định thay vì thêm người trực.
- **Người trực được quyền mitigate** (rollback, tắt flag) mà không phải xin phép ai lúc 2 giờ sáng.

## Bài tập

### Bài 1: Đọc tín hiệu và chọn việc làm đầu tiên

**Đề:** 14:02 deploy xong. 14:06: p99 `/checkout` từ 180 ms lên 4 s, 5xx 15%. `hikaricp.connections.active = 30 = max`, `pending = 60`. CPU DB 95%. CPU pod 20%. Bạn là IC: SEV mấy, việc làm đầu tiên, và hai đề xuất bạn sẽ từ chối?

### Bài 2: Viết lại action item

**Đề:** postmortem sự cố chứng chỉ hết hạn có ba action item: "Nhớ gia hạn chứng chỉ", "Thêm monitoring", "Viết tài liệu". Viết lại thành action item tốt.

::::deep[Lời giải Bài 1 và Bài 2]
**Bài 1:**
- **SEV1 hoặc SEV2** tuỳ tỉ trọng của checkout; checkout là luồng ra tiền nên khai báo SEV1 rồi hạ nếu cần.
- Tín hiệu khớp mẫu "query chậm sau deploy dẫn tới cạn pool": pool đầy và có người chờ, DB CPU cao còn pod CPU thấp, bắt đầu 4 phút sau deploy.
- **Việc đầu tiên:** rollback bản 14:02 (mitigate), đồng thời một người lấy danh sách query đang chạy lâu (`pg_stat_activity` sắp theo `now() - query_start`) và vài trace chậm làm bằng chứng.
- **Từ chối:** (1) tăng `maximumPoolSize` lên 100: DB đã 95% CPU, thêm connection là thêm query đồng thời, làm DB chậm hơn. (2) Scale thêm pod: pod không phải chỗ nghẽn, mỗi pod mới còn mở thêm connection vào DB. (Một đề xuất cũng nên hoãn: "tìm cho ra query nào rồi mới quyết" — rollback trước, tìm sau.)

**Bài 2:**

| Việc | Loại | Owner | Hạn |
| --- | --- | --- | --- |
| Chuyển mọi chứng chỉ công khai sang tự động gia hạn (ACME/cert-manager), không còn chứng chỉ gia hạn tay | loại bỏ | @ops-lead | 2 tuần |
| Job hằng ngày kiểm tra hạn mọi endpoint TLS (cả nội bộ, cả truststore), alert ở 30 và 7 ngày | phát hiện | @sre | 1 tuần |
| Runbook "chứng chỉ hết hạn": gia hạn khẩn, reload không downtime, kiểm tra client pin chứng chỉ | giảm thiệt hại | @sre | 1 tuần |

"Viết tài liệu" trở thành runbook có nội dung cụ thể; "nhớ gia hạn" bị thay bằng việc loại bỏ thao tác tay.
::::

## Ghi nhớ

- Kể được năm bước của vòng đời sự cố và đầu ra của từng bước.
- Giải thích được vì sao IC không tự debug, và vì sao mitigate trước khi tìm nguyên nhân.
- Biết thứ tự debug: thay đổi gần đây → metric → log → trace, và lấy bằng chứng trước khi restart.
- Nhận ra tín hiệu của tám mẫu sự cố, nhất là phân biệt cạn pool với pool quá nhỏ, và OOM của JVM với OOMKilled.
- Viết được một action item có owner, hạn và thuộc loại "loại bỏ" hoặc "tự động chặn".

## Câu hỏi phỏng vấn

### Junior

:::interview[Postmortem "blameless" nghĩa là gì, và vì sao cần?]{level=junior}
**Là postmortem tập trung vào hệ thống và quy trình đã để lỗi lọt qua, không vào việc ai có lỗi. Cần vì nếu bị phạt khi nói thật, người ta giấu chi tiết, và tổ chức không học được gì.**
Câu hỏi đúng là "rào chắn nào thiếu" chứ không phải "ai chạy lệnh đó". Blameless không có nghĩa là không có trách nhiệm: action item vẫn có owner và hạn.
:::

### Mid

:::interview[Vì sao incident commander không nên tự debug?]{level=mid}
**Vì IC giữ bức tranh chung: ai đang làm gì, có cần thêm người không, có nên rollback không, khi nào báo khách hàng. Người đang đọc log không theo dõi được những việc đó.**
Nếu IC là người duy nhất biết hệ thống, họ chuyển vai IC cho người khác một cách rõ ràng rồi mới nhảy vào debug.
:::

:::interview[Khi nào rollback, khi nào fix forward?]{level=mid}
**Mặc định rollback khi sự cố bắt đầu sau một thay đổi, vì bản cũ đã chạy ổn và rollback nhanh. Fix forward chỉ khi rollback không an toàn (migration không tương thích ngược, dữ liệu đã đổi định dạng) hoặc bản vá rất nhỏ và chắc.**
Fix forward lúc căng thẳng dễ tạo sự cố thứ hai. Thiết kế deploy để rollback luôn được: expand/contract cho schema, feature flag cho tính năng.
:::

### Senior

:::interview[API trả 5xx tăng đột biến. Kể từng bước bạn làm trong 15 phút đầu.]{level=senior}
**Khai báo sự cố và SEV, nhận vai IC hoặc giao vai, hỏi "cái gì vừa thay đổi", mitigate nếu thấy thay đổi đáng nghi, rồi thu hẹp bằng metric → log → trace.**
- Phút 0–3: mở kênh, SEV, vai trò, thông báo đầu tiên với giờ cập nhật tiếp.
- Phút 3–8: deploy/config/flag gần đây? Có thì rollback. Metric RED theo endpoint và pod: một endpoint hay tất cả, một pod hay mọi pod.
- Phút 8–15: metric tài nguyên (pool, heap, CPU DB, downstream), log nhóm theo exception, vài trace lỗi. Lấy bằng chứng trước khi restart.
:::

:::interview[Log báo "Connection is not available, request timed out after 30000ms". Bạn phân tích thế nào, có tăng pool không?]{level=senior}
**Pool đã cạn: mọi connection đang được mượn và request phải chờ quá `connectionTimeout`. Trước khi tăng pool, xem connection bị giữ lâu vì sao; thường là query chậm, transaction dài hoặc gọi HTTP trong transaction.**
Nếu DB đã quá tải, tăng pool làm tệ hơn. Nhìn `hikaricp.connections.usage`, `pg_stat_activity`, trace của span DB. Mitigate: rollback nếu sau deploy, statement timeout, tách pool cho truy vấn nặng.
:::

:::interview[Retry storm là gì và bạn phòng thế nào?]{level=senior}
**Là khi downstream chậm, các tầng phía trên cùng retry, nhân số request lên nhiều lần đúng lúc downstream yếu nhất; ba tầng mỗi tầng 3 lần retry là tới 64 lời gọi cho một request.**
Phòng: retry chỉ ở một tầng (thường là gần người dùng nhất hoặc gần downstream nhất), backoff có jitter, retry budget (ví dụ tối đa 10% request là retry), circuit breaker, và chỉ retry lỗi tạm thời với thao tác idempotent.
:::

:::interview[Thế nào là một action item tốt sau postmortem?]{level=senior}
**Cụ thể, có owner, có hạn, được theo dõi, và thay đổi hệ thống thay vì dựa vào trí nhớ của người: ưu tiên loại bỏ khả năng lỗi, rồi tự động chặn, rồi phát hiện sớm hơn.**
"Cẩn thận hơn" và "cải thiện monitoring" là action item yếu. Ít mà làm xong tốt hơn nhiều mà bỏ dở; theo dõi tỉ lệ hoàn thành hằng tháng.
:::

:::interview[On-call của team bạn bị đánh thức quá nhiều. Bạn cải thiện thế nào?]{level=senior}
**Đếm alert theo loại và hỏi mỗi alert "có cần người làm gì ngay không"; alert không cần hành động thì xoá hoặc hạ thành ticket, alert theo nguyên nhân thì đổi sang alert theo triệu chứng/SLO.**
Thêm runbook cho mỗi alert còn lại, cho người trực quyền mitigate, và đưa các nguồn sự cố lặp lại vào kế hoạch kỹ thuật thay vì thêm người trực.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| incident commander | /ˈɪnsɪdənt kəˈmændər/ | người điều phối sự cố | "As incident commander, I don't touch the keyboard; I coordinate." |
| mitigate | /ˈmɪtɪɡeɪt/ | giảm thiệt hại | "We mitigated first by rolling back, then looked for the root cause." |
| roll back | /roʊl bæk/ | quay về bản trước | "The incident started right after the deploy, so we rolled back." |
| shed load | /ʃed loʊd/ | cắt bớt tải | "We shed load by disabling recommendations during the peak." |
| blameless | /ˈbleɪmləs/ | không đổ lỗi | "A blameless postmortem asks what let the mistake through." |
| contributing factor | /kənˈtrɪbjətɪŋ ˈfæktər/ | yếu tố góp phần | "The missing index was one contributing factor; the shared pool was another." |
| action item | /ˈækʃən ˈaɪtəm/ | việc cần làm | "Every action item has an owner and a due date." |
| runbook | /ˈrʌnbʊk/ | sổ tay xử lý | "Each alert links to a runbook with the first steps." |
| alert fatigue | /əˈlɝːt fəˈtiːɡ/ | mệt mỏi vì alert | "Non-actionable alerts cause alert fatigue." |
| near miss | /nɪr mɪs/ | suýt thành sự cố | "We write postmortems for near misses too." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
