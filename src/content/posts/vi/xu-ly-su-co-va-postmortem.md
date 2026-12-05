---
title: "Xử lý sự cố production và viết postmortem"
description: "Vòng đời sự cố (phát hiện, phân loại, giảm thiệt hại, khắc phục, rút kinh nghiệm), mức độ SEV, vai trò incident commander/comms/ops, ưu tiên mitigate trước, mẫu thông báo, debug từng bước metric → log → trace, tám mẫu sự cố backend hay gặp với tín hiệu, việc làm đầu tiên và cách sửa, mẫu postmortem blameless có ví dụ, action item thật sự ngăn tái diễn, và on-call."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [incident-response, postmortem, on-call, sre, debugging]
---

Lúc 2 giờ sáng, API trả 503, năm người cùng mở dashboard, mỗi người thử một giả thuyết, không ai báo khách hàng. Bài này là quy trình tránh cảnh đó: ai làm gì, debug theo thứ tự nào, viết postmortem sao cho lỗi không lặp lại.

:::summary
```mermaid
flowchart LR
  D["Phát hiện"] --> T["Phân loại SEV"]
  T --> R["Gán vai trò: IC, comms, ops"]
  R --> M["Mitigate: rollback, tắt flag, cắt tải"]
  M --> F["Khắc phục gốc"]
  F --> P["Postmortem blameless"]
```

- Vòng đời: phát hiện → phân loại → **giảm thiệt hại** → khắc phục → rút kinh nghiệm.
- **Mitigate trước** khi tìm gốc: lỗi sau một thay đổi thì rollback trước.
- Ba vai trò: **incident commander** điều phối (không tự debug), comms thông báo, ops làm kỹ thuật.
- Debug: cái gì vừa thay đổi → metric (ở đâu, từ lúc nào) → log (lỗi gì) → trace (chậm ở đâu).
- **Postmortem blameless** hỏi "hệ thống nào cho phép", không hỏi "ai làm"; action item có owner, hạn.

**Đọc tiếp nếu:** bạn sắp vào lịch on-call.
:::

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

## 1. Vấn đề

14:02 deploy xong, 14:06 checkout lỗi 15%. Năm kỹ sư cùng vào kênh: hai người restart pod, một người tăng pool lên 100, một người deploy bản vá vội. Không ai rollback, không ai báo khách hàng. Sự cố kéo dài **33 phút** thay vì 5, và restart đã xoá mất thread dump cần để tìm gốc.

## 2. Ý chính

Như đội cứu hoả: chỉ huy đứng ngoài nhìn toàn cảnh, đội còn lại dập lửa; điều tra sau khi lửa tắt.

| Vai trò | Làm gì |
| --- | --- |
| **Incident commander (IC)** | điều phối, quyết rollback, gọi thêm người; **không** tự debug |
| **Comms** | báo nội bộ và khách hàng đúng nhịp: bị gì, đang làm gì, khi nào có tin tiếp |
| **Ops / chuyên gia** | làm kỹ thuật, báo IC trước thao tác nguy hiểm |

Chưa chắc thì khai **SEV cao**: hạ SEV2 xuống SEV3 tốn vài tin nhắn, khai SEV3 cho một SEV1 thật mất 30 phút đầu.

### 2.1 Mitigate bằng gì?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Rollback deploy/config | lỗi sau một thay đổi (mặc định) | migration đã xoá cột, dữ liệu đã đổi định dạng |
| Tắt feature flag | tính năng mới lỗi | không có kill switch |
| Scale out | tải tăng thật | nghẽn ở DB hay downstream |
| Fix forward | rollback không an toàn, bản vá rất nhỏ và chắc | còn đang đoán gốc |

### 2.2 Mẫu sự cố hay gặp

| Mẫu | Tín hiệu | Việc đầu tiên |
| --- | --- | --- |
| Cạn connection pool | `active = max`, `pending > 0` | tìm chỗ giữ lâu; rollback nếu sau deploy |
| Query chậm sau deploy | p99, CPU DB tăng đúng giờ deploy | rollback |
| OOMKilled | exit 137, không stack trace | heap dump rồi restart |

**Restart trước khi lấy bằng chứng** xoá heap, thread dump, trạng thái pool: tách một pod lỗi khỏi load balancer, lấy bằng chứng, rồi mới restart phần còn lại.

## 3. Trong thực tế

```bash
kubectl describe pod <pod>                    # Last State: OOMKilled, Exit Code 137
kubectl logs <pod> --previous                 # log của container trước khi restart
kubectl exec <pod> -- jcmd 1 Thread.print     # thread dump: chụp 2–3 lần cách vài giây
kubectl exec <pod> -- jcmd 1 GC.heap_dump /tmp/heap.hprof
openssl s_client -connect host:443 -servername host </dev/null \
  | openssl x509 -noout -checkend 2592000     # exit 1 nếu hết hạn trong 30 ngày
```

```text
[SEV2] Thanh toán thẻ lỗi một phần - ĐANG XỬ LÝ
Ảnh hưởng: ~30% giao dịch thẻ lỗi từ 14:05. Ví điện tử bình thường.
Đang làm: đã rollback bản 14:00, đang theo dõi tỉ lệ lỗi.
IC: @an  Comms: @binh  Kênh: #inc-payment  Tin tiếp: 14:45
```

Đừng thử ba thay đổi cùng lúc: mỗi lần một giả thuyết.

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

"Kỹ sư A chạy nhầm lệnh" không sửa được gì; "lệnh xoá production không cần xác nhận" thì sửa được. Phần "may mắn" quan trọng: "may là xảy ra giờ hành chính" là lỗ hổng chờ lần sau. Viết cho mọi SEV1/SEV2 và near miss.
::::

## 4. Làm việc với AI

**Giao cho AI:** tóm tắt log và thread dump thành nhóm, nháp dòng thời gian từ kênh sự cố, nháp postmortem.

**Tự kiểm trong bản nháp AI viết:**

- [ ] Dòng thời gian có múi giờ, khớp với log và lịch sử deploy.
- [ ] Không câu nào đổ lỗi cho người; câu hỏi là "hệ thống nào cho phép".
- [ ] 3–5 action item, mỗi cái có owner, hạn, ticket.
- [ ] Action item thay đổi hệ thống (chặn tự động, alert), không phải "cẩn thận hơn".

## 5. Bài tập

### Bài 1: Bạn là IC

14:02 deploy xong. 14:06: p99 `/checkout` từ 180 ms lên 4 s, 5xx 15%. `hikaricp.connections.active = 30 = max`, `pending = 60`. CPU DB 95%, CPU pod 20%. SEV mấy, việc đầu tiên, và hai đề xuất bạn sẽ từ chối?

::::deep[Lời giải Bài 1]
- **SEV1**: checkout là luồng ra tiền; hạ sau nếu thấy ít người bị.
- Khớp mẫu "query chậm sau deploy dẫn tới cạn pool": pool đầy có người chờ, CPU DB cao còn pod thấp, bắt đầu 4 phút sau deploy.
- **Việc đầu tiên**: rollback bản 14:02; song song một người lấy query chạy lâu (`pg_stat_activity` theo `now() - query_start`) và vài trace chậm làm bằng chứng.
- **Từ chối**: tăng `maximumPoolSize` lên 100 (DB đã 95% CPU, thêm connection là thêm query đồng thời); scale thêm pod (pod không phải bottleneck, pod mới mở thêm connection vào DB).
::::

### Bài 2: Viết lại action item

Postmortem sự cố chứng chỉ hết hạn có ba action item: "Nhớ gia hạn chứng chỉ", "Thêm monitoring", "Viết tài liệu". Viết lại.

::::deep[Lời giải Bài 2]
| Yếu | Tốt |
| --- | --- |
| Nhớ gia hạn chứng chỉ | Tự gia hạn bằng ACME (cert-manager) cho mọi domain công khai; owner, hạn, ticket |
| Thêm monitoring | Job hằng ngày `openssl ... -checkend 2592000` cho mọi domain và chứng chỉ nội bộ, alert dưới 30 ngày |
| Viết tài liệu | Runbook "chứng chỉ hết hạn": lệnh kiểm, cách gia hạn tay, cách reload, gắn vào alert |

Thứ tự ưu tiên: loại bỏ (tự gia hạn) → phát hiện sớm (alert) → giảm thiệt hại (runbook). Hạn tối đa của chứng chỉ TLS công khai đang giảm dần, nên gia hạn tay không còn khả thi.
::::

## Tóm tắt

- Mitigate trước, tìm gốc sau; lỗi sau thay đổi thì rollback.
- IC điều phối, không tự debug; chưa chắc thì khai SEV cao.
- Debug: thay đổi gần đây → metric → log → trace.
- Lấy bằng chứng trước khi restart.
- Postmortem blameless; action item thay đổi hệ thống, có owner và hạn.

Đọc thêm: [Timeout, retry và circuit breaker](/posts/timeout-retry-va-circuit-breaker).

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
