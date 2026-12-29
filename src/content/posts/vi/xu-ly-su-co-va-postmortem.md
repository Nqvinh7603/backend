---
title: "Xử lý sự cố production và viết postmortem"
description: "Deploy xong 4 phút thì checkout lỗi 15%, năm kỹ sư cùng nhảy vào mà mất tới 33 phút mới hết. Đi lại buổi đó để thấy ai nên làm gì, vì sao lùi bản deploy trước khi tìm nguyên nhân, lấy bằng chứng gì trước khi restart, và viết postmortem sao cho lần sau không lặp lại."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [incident-response, postmortem, on-call, sre, debugging]
---

:::summary
Khi có sự cố, việc đầu tiên là làm cho người dùng hết lỗi, hiểu vì sao thì để sau. Một người đứng ra điều phối và không debug, một người báo cho khách, những người còn lại sửa. Xong rồi thì viết lại chuyện đã xảy ra, hỏi hệ thống đã để lọt lỗi bằng cách nào, và giao từng việc cụ thể có người nhận.
:::

::::sheet
### Năm bước xử lý sự cố, chỉ số MTTD và MTTR
Một sự cố đi qua năm bước. **MTTD** là thời gian trung bình để phát hiện, **MTTR** là thời gian trung bình để phục hồi.

```mermaid
flowchart TD
  A["Phát hiện: người dùng bị gì?"] --> B["Phân loại: SEV mấy?"]
  B --> C["Mitigate: hết lỗi ngay"]
  C --> D["Khắc phục gốc"]
  D --> E["Postmortem + action item"]
  E -.->|"chặn lặp lại"| A
```

### Mức SEV và vai trò IC, Comms, Ops, Scribe
SEV là mức nghiêm trọng, tính theo ảnh hưởng tới người dùng. Người điều phối (**incident commander**, IC) và người sửa nên là hai người khác nhau.

| Vai trò | Làm gì |
| --- | --- |
| IC | Điều phối, quyết định rollback, không tự debug |
| Comms | Báo tin cho nội bộ và khách hàng |
| Ops | Sửa lỗi, báo IC trước khi thay đổi |
| Scribe | Ghi dòng thời gian |

### Mitigate bằng rollback trước, tìm root cause sau
Việc đầu tiên là làm người dùng hết lỗi. Lỗi bắt đầu sau một thay đổi thì rollback rồi mới điều tra.

- Rollback là lựa chọn mặc định vì bản cũ đã chạy ổn.
- Tắt feature flag còn nhanh hơn, nếu tính năng có flag.
- Thêm pod không giúp được khi nghẽn ở database.
- Cắt tải (shed load) là rate limit hoặc trả 503 sớm.

### Debug theo thứ tự metric, log, trace
Metric cho biết service nào lỗi và từ lúc nào. Log cho biết lỗi gì, còn trace cho biết bước nào chậm.

```mermaid
flowchart TD
  A["5xx, p99 tăng"] --> B{"Vừa thay đổi gì?"}
  B -->|"deploy, flag"| R["Đảo ngược"]
  B -->|"không rõ"| C["Metric RED, USE"]
  C --> D["Log: nhóm theo exception"]
  D --> E["Trace: span chậm"]
```

### Dấu hiệu cạn connection pool, OOMKilled, đầy đĩa, lỗi TLS
Nhiều sự cố có dấu hiệu riêng giúp đoán nguyên nhân.

| Dấu hiệu | Nguyên nhân thường gặp |
| --- | --- |
| `active = max`, `pending > 0` | Cạn connection pool |
| Exit code 137, không stack trace | OOMKilled do vượt giới hạn RAM |
| `df` báo đầy, `du` không thấy file lớn | File đã xoá nhưng process còn mở |
| Lỗi TLS bắt đầu cùng một lúc | Chứng chỉ hết hạn |

### Postmortem blameless và action item
Postmortem **blameless** hỏi hệ thống đã để lọt lỗi bằng cách nào, không đổ lỗi cho ai. Mỗi action item có người nhận và hạn.

- Ưu tiên loại bỏ lỗi, rồi tự động chặn, rồi phát hiện sớm.
- Action item yếu: "cẩn thận hơn khi viết query".
- Action item tốt: "CI fail nếu query quét toàn bảng lớn".
- Chọn 3–5 việc tác động lớn nhất và theo dõi tới khi xong.

### Ghi nhớ
- Năm bước là phát hiện, phân loại, mitigate, khắc phục và viết postmortem.
- Chưa chắc mức nào thì khai SEV cao rồi hạ sau.
- Lấy thread dump, heap dump và log trước khi restart.
- Đặt alert theo triệu chứng, mỗi alert có một runbook.
### Điểm phỏng vấn
- Vì sao IC không tự debug? → IC phải theo dõi ai đang làm gì và quyết định rollback.
- Rollback hay fix forward? → Rollback là mặc định, chỉ fix forward khi rollback không an toàn.
- Pool cạn thì có tăng pool không? → Chưa, cần tìm vì sao connection bị giữ lâu.
### Lỗi thường gặp
- Mọi người cùng debug mà không ai điều phối hay báo cho khách.
- Tăng `maximumPoolSize` khi database đã 95% CPU làm nó chịu thêm tải.
- Action item "nhắc team double-check" không ngăn được lỗi lặp lại.
::::

14:02 deploy xong. 14:06 checkout bắt đầu lỗi, 15% số request. Năm kỹ sư vào kênh chat gần như cùng lúc. Hai người restart pod. Một người tăng connection pool lên 100. Một người viết vội bản vá rồi đẩy lên. Người thứ năm đọc log. Không ai lùi bản deploy lúc 14:02, và không ai báo cho khách.

33 phút sau mới hết lỗi, trong khi lùi lại chỉ mất chừng 5 phút. Tới lúc tìm nguyên nhân thì không còn dữ liệu để xem, vì mấy lần restart đã xoá hết trạng thái trong các pod.

Cả năm người đều giỏi và đều làm việc thật. Họ thiếu một thoả thuận từ trước về việc ai làm gì.

## Phân vai incident commander, comms và khai mức SEV

Người đầu tiên vào kênh nên nhận vai điều phối, gọi là incident commander, và nói ra cho mọi người biết. Người này không mở log. Họ hỏi xem ai đang làm gì, quyết có lùi bản deploy không, gọi thêm người, và giữ cho mỗi lúc chỉ có một thay đổi. Ba người cùng đổi ba thứ mà hết lỗi thì cũng chẳng biết nhờ cái nào.

Một người khác lo báo tin. Khách và sếp cần biết đang bị gì, đang làm gì, và lúc nào có tin tiếp. Có giờ hẹn rồi thì không ai phải vào kênh hỏi "xong chưa":

```text
[SEV2] Thanh toán thẻ lỗi một phần - ĐANG XỬ LÝ
Ảnh hưởng: ~30% giao dịch thẻ lỗi từ 14:05. Ví điện tử bình thường.
Đang làm: đã rollback bản 14:00, đang theo dõi tỉ lệ lỗi.
IC: @an  Comms: @binh  Kênh: #inc-payment  Tin tiếp: 14:45
```

SEV là mức nghiêm trọng, tính theo người dùng bị ảnh hưởng thế nào. Chưa chắc thì cứ khai cao. Hạ từ SEV2 xuống SEV3 chỉ tốn vài tin nhắn, còn khai SEV3 cho một sự cố lớn là mất nửa tiếng đầu vì thiếu người.

```mermaid
flowchart LR
  D["Phát hiện"] --> T["Phân loại SEV"]
  T --> R["Gán vai trò: IC, comms, ops"]
  R --> M["Mitigate: rollback, tắt flag, cắt tải"]
  M --> F["Khắc phục gốc"]
  F --> P["Postmortem blameless"]
```

## Rollback trước, tìm root cause sau

Câu đầu tiên cần hỏi là vừa có gì thay đổi. Lỗi bắt đầu 4 phút sau một bản deploy thì lùi bản đó (rollback), chưa cần biết nó sai ở đâu. Bản hôm qua đã chạy cả ngày, còn bản vá viết trong 10 phút thì chưa ai thử. Tính năng nằm sau feature flag thì tắt flag còn nhanh hơn.

Có lúc không lùi được, như khi migration đã xoá cột mà bản cũ cần. Lúc đó mới sửa lỗi rồi deploy bản mới (fix forward), và bản vá phải thật nhỏ. Tăng thêm pod chỉ giúp khi tải tăng thật. Nghẽn ở database thì thêm pod chỉ làm database nhận thêm connection và chậm hơn.

Không có gì vừa thay đổi thì đi từ rộng tới hẹp. Metric cho biết lỗi ở service nào, từ lúc nào. Log cho biết lỗi gì. Trace cho biết chậm ở bước nào.

## Lấy thread dump, heap dump và log trước khi restart pod

Restart thường làm hết lỗi, nhưng cũng xoá luôn dữ liệu cho biết vì sao lỗi. Nếu còn vài phút, rút một pod đang hỏng ra khỏi load balancer rồi lấy từ nó những thứ này. Các pod khác thì cứ restart.

```bash
kubectl describe pod <pod>                    # Last State: OOMKilled, Exit Code 137
kubectl logs <pod> --previous                 # log của container trước khi restart
kubectl exec <pod> -- jcmd 1 Thread.print     # thread dump: chụp 2–3 lần cách vài giây
kubectl exec <pod> -- jcmd 1 GC.heap_dump /tmp/heap.hprof
openssl s_client -connect host:443 -servername host </dev/null \
  | openssl x509 -noout -checkend 2592000     # exit 1 nếu hết hạn trong 30 ngày
```

Hai lệnh `jcmd` cần JDK trong image. Image chỉ có JRE thì `kill -3 1` cũng in thread dump ra log của container. Lấy heap dump thì JVM đứng lại một lúc, nên phải rút pod khỏi traffic trước. Gặp exit code 137 thì container đã chết rồi, chẳng còn heap mà lấy: hãy lấy ở một pod khác có bộ nhớ đang tăng.

Lệnh cuối kiểm tra hạn của chứng chỉ TLS. Dùng nó khi nhiều kết nối cùng lỗi một lúc mà không ai deploy gì, vì nguyên nhân thường là chứng chỉ hết hạn.

## Viết postmortem blameless và action item

Trong một hai ngày sau, khi còn nhớ, viết postmortem. Khung thì ngắn thôi:

::::deep[Khung postmortem]
```markdown
# Postmortem: <tiêu đề> (SEV<n>, <ngày>)
## Tóm tắt         2–3 câu: chuyện gì, ảnh hưởng, khắc phục thế nào
## Ảnh hưởng       ai, bao nhiêu, bao lâu, mất gì (đơn, tiền, SLO)
## Dòng thời gian  giờ (có múi giờ) | sự kiện
## Yếu tố góp phần  thường nhiều yếu tố, không một "root cause"
## Điều đã làm tốt / chỗ may mắn
## Action item     việc | owner | hạn | ticket
```
::::

Khó nhất là viết mà không đổ lỗi cho ai. "Kỹ sư A chạy nhầm lệnh" đọc xong không sửa được gì, và lần sau A sẽ giấu. "Lệnh xoá trên production không hỏi lại" thì sửa được. Hỏi xem hệ thống đã để lọt lỗi đó bằng cách nào.

Phần chỗ may mắn cũng đáng viết. "May là xảy ra trong giờ hành chính" nghĩa là xảy ra ban đêm thì sẽ tệ hơn, và bạn vừa tìm thấy một việc cần làm.

Cuối cùng chọn ba tới năm việc, mỗi việc có người nhận và có hạn. Việc tốt là việc thay đổi hệ thống, như cho CI chặn một kiểu query. "Lần sau cẩn thận hơn" thì vài tuần là quên. Nhờ AI ráp dòng thời gian từ kênh chat thì được, nhưng phải so lại với log và lịch sử deploy, vì nó hay lẫn múi giờ.

## Bài tập

### Bài 1: Làm incident commander khi checkout lỗi 15%

Vẫn vụ 14:02, giờ bạn có thêm số. p99 của `/checkout` từ 180 ms lên 4 giây, 5xx 15%. `hikaricp.connections.active` là 30, bằng mức tối đa, `pending` là 60. CPU database 95%, CPU pod 20%. Bạn khai SEV mấy, làm gì trước, và từ chối hai đề xuất nào?

::::deep[Lời giải Bài 1]
Khai SEV1, vì checkout lỗi thì khách không mua được hàng. Hạ sau nếu thấy ít người bị ảnh hưởng.

Lùi bản 14:02 ngay. Trong lúc đó nhờ một người lấy bằng chứng: các query đang chạy lâu trong `pg_stat_activity` và vài trace chậm. Số liệu cho thấy nhiều khả năng bản mới có một query nặng. Database bận, query giữ connection lâu, pool cạn và request xếp hàng.

Từ chối tăng pool lên 100. Database đã 95% CPU, thêm connection là thêm query chạy cùng lúc. Từ chối thêm pod, vì pod đang rảnh, mà mỗi pod mới lại mở thêm một bộ connection vào database.
::::

### Bài 2: Viết lại action item sau sự cố chứng chỉ hết hạn

Sau sự cố chứng chỉ hết hạn, postmortem ghi ba việc: "Nhớ gia hạn chứng chỉ", "Thêm monitoring", "Viết tài liệu". Viết lại cho làm được.

::::deep[Lời giải Bài 2]
Việc đáng làm nhất là bỏ hẳn chuyện phải nhớ: cho mọi domain công khai tự gia hạn qua ACME, ví dụ bằng cert-manager. Thời hạn tối đa của chứng chỉ công khai đang được rút ngắn dần nên gia hạn tay sẽ ngày càng tốn công.

Thứ hai là biết sớm khi cách trên hỏng: job hằng ngày chạy `openssl ... -checkend 2592000` cho mọi domain, kể cả chứng chỉ nội bộ, còn dưới 30 ngày thì báo động.

Thứ ba là một runbook "chứng chỉ hết hạn" gắn ngay vào cảnh báo đó, có lệnh kiểm, cách gia hạn tay và cách reload.

Mỗi việc ghi tên một người, một ngày và một ticket.
::::

Nhiều sự cố lan rộng vì một service cứ chờ mãi service khác, đọc tiếp [Timeout, retry và circuit breaker](https://steelreed.com/posts/timeout-retry-va-circuit-breaker/).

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
