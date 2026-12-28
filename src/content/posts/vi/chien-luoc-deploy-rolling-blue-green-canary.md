---
title: "Chiến lược deploy: rolling, blue-green, canary, feature flag và zero-downtime trên Kubernetes"
description: "Mỗi lần deploy 6 pod là client thấy 40 tới 60 lỗi 502, và một lần đổi tên cột làm ba pod cũ gãy theo. Cách cấu hình Kubernetes với Spring Boot để không rơi request, đổi schema qua nhiều release, và lúc nào cần tới canary, blue-green hay feature flag."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [deployment, kubernetes, canary, blue-green, expand-contract, readiness-probe]
---

:::summary
Rolling update là lựa chọn mặc định. Muốn nó không rơi request thì pod mới phải sẵn sàng mới nhận khách, pod cũ phải đợi khách ngừng tới rồi mới tắt. Trong lúc đó hai phiên bản dùng chung một database, nên đổi schema phải trải ra nhiều release. Thay đổi nào rủi ro thì cho một phần nhỏ traffic đi trước, hoặc giấu sau feature flag.
:::

::::sheet
### Các chiến lược deploy
Các cách khác nhau ở ba thứ: rollback nhanh tới đâu, tốn thêm bao nhiêu máy, có để **hai phiên bản chạy cùng lúc** không.

| Chiến lược | Rollback | Chi phí thêm |
| --- | --- | --- |
| Rolling (mặc định K8s) | `rollout undo`, chạy dần | Vài pod |
| Blue-green | Đổi router về blue: vài giây | Gấp đôi lúc chuyển |
| Canary | Trọng số về 0 | Ít |
| Feature flag | Tắt flag: tức thì | Gần 0 |

### Canary chạy thế nào
Cho 1–5% traffic sang bản mới, **so với bản cũ cùng lúc**, tăng dần nếu số đo tốt, về 0 nếu xấu.

```mermaid
flowchart TD
  A["Canary 5% traffic"] --> B{"Error rate, p99, SLO burn"}
  B -->|tốt| C["25% rồi 50%"]
  C --> D["100%, xoá bản cũ"]
  B -->|xấu| R["Trọng số về 0"]
```

### Deploy khác release
Deploy là đưa binary lên máy; release là cho người dùng thấy. **Feature flag** tách hai việc, tắt được trong vài giây.

- **Release flag**: giấu code dở, sống vài tuần
- **Kill switch**: tắt tính năng nặng khi quá tải
- **Experiment flag**: chia người dùng theo hash user id

### Đổi schema bằng expand/contract
Bản N và N+1 dùng chung database, nên đổi tên cột phải qua nhiều release: **expand**, migrate, rồi mới **contract**.

```mermaid
flowchart TD
  A["Expand: thêm phone_number, ghi cả hai"] --> B["Backfill theo batch"]
  B --> C["Đọc cột mới, vẫn ghi cả hai"]
  C --> D["Chỉ ghi cột mới"]
  D --> E["Contract: xoá cột phone"]
```

### Ba probe và graceful shutdown
**Readiness** quyết định nhận traffic, **liveness** quyết định restart, startup che hai cái kia lúc khởi động chậm.

- Liveness chỉ kiểm tra trạng thái nội bộ, không gọi DB
- `maxSurge: 1, maxUnavailable: 0`: không giảm năng lực
- SIGTERM: readiness thành `REFUSING_TRAFFIC`, chờ request xong
- `preStop` sleep vì gỡ endpoints chạy song song

### Ghi nhớ
- Mọi chiến lược trừ recreate đều có hai bản chạy cùng lúc.
- Không đổi tên hay xoá cột cùng release với code.
- Rollback code được, `DROP COLUMN` thì không.
- Canary cần tiêu chí dừng bằng số.
### Điểm phỏng vấn
- Readiness khác liveness? → Readiness gỡ khỏi traffic, liveness restart container.
- Đổi tên cột không downtime? → Expand/contract qua nhiều release, mỗi bước rollback được.
- Blue-green hay canary? → Blue-green rollback tức thì; canary giới hạn số người bị lỗi.
### Lỗi thường gặp
- Liveness kiểm tra database: DB chậm là cả cụm restart cùng lúc.
- Canary 1% với ít traffic: quá ít request để kết luận.
- Để feature flag sống mãi, không bao giờ xoá.
::::

Team deploy rolling một service 6 pod. Lần nào cũng vậy, client thấy 40 tới 60 lỗi 502 rồi mọi thứ trở lại bình thường. Chưa kịp sửa chuyện đó thì tới một bản đổi tên cột `phone` thành `phone_number`. Migration vừa chạy xong, ba pod cũ chưa kịp thay lỗi ngay lập tức, vì cột chúng đang đọc không còn nữa.

Hai chuyện trông chẳng liên quan, nhưng cùng xảy ra trong một khoảng: lúc pod cũ và pod mới cùng sống. Rolling update thay pod từng ít một, nên khoảng đó lần deploy nào cũng có.

## Bốn mươi lỗi 502 đến từ hai phía

Một phần đến từ pod mới, nhận request khi Spring còn đang khởi động. Readiness probe lo chỗ này: pod chưa báo sẵn sàng thì Service chưa gửi gì tới.

Phần còn lại đến từ pod cũ. Khi tắt một pod, Kubernetes vừa gửi SIGTERM vừa gỡ pod khỏi danh sách nhận traffic, hai việc chạy song song. App ngừng nhận kết nối ngay, còn Ingress vài giây sau mới biết. Request rơi vào vài giây đó thành 502.

```properties
# application.properties
# /livez, /readyz trên port chính
management.endpoint.health.probes.add-additional-paths=true
management.endpoint.health.group.readiness.include=readinessState,db
# SIGTERM: ngừng nhận mới, chờ request đang chạy
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=30s
```

```yaml
# Deployment
spec:
  minReadySeconds: 10
  strategy:
    rollingUpdate: { maxSurge: 1, maxUnavailable: 0 }       # luôn đủ pod available
  template:
    spec:
      terminationGracePeriodSeconds: 45                     # > 10 + 30
      containers:
        - name: app
          lifecycle:
            preStop: { exec: { command: ["sleep", "10"] } }   # chờ endpoints cập nhật
```

`preStop` cho pod ngủ 10 giây rồi app mới nhận SIGTERM, đủ để Ingress ngừng gửi tới. Sau đó app có tối đa 30 giây làm nốt việc đang dở. `terminationGracePeriodSeconds` tính cho cả hai đoạn nên phải lớn hơn 40, quá hạn là bị giết ngang. `server.shutdown=graceful` đã là mặc định từ Spring Boot 3.4, ghi ra cho ai còn ở bản cũ. Còn `maxUnavailable: 0` giữ đủ số pod trong suốt lúc thay, đổi lại rollout chậm hơn và cluster phải còn chỗ cho một pod dư.

## Đừng để liveness hỏi thăm database

Readiness trượt thì pod tạm thời không nhận traffic. Liveness trượt thì container bị khởi động lại. Nhiều nơi trỏ cả hai vào cùng một endpoint có kiểm tra database. Tới hôm database chậm, liveness trượt ở mọi pod, cả cụm khởi động lại cùng lúc rồi cùng nhau mở kết nối mới vào cái database đang ngộp. Liveness chỉ nên nhìn trạng thái bên trong app.

Dòng `readinessState,db` ở trên cũng có hai mặt. Một pod mất kết nối riêng nó sẽ được gỡ ra, đó là điều mình muốn. Nhưng database chết hẳn thì mọi pod cùng bị gỡ. App vẫn làm được gì đó khi không có database thì bỏ `db` đi.

## Đổi tên một cột mất năm bước

Quay lại cột `phone`. Migration phải chạy được với bản code ngay trước nó, nên việc đổi tên được kéo ra nhiều release. Cách này gọi là expand/contract:

1. Thêm cột `phone_number`, code ghi vào cả hai cột.
2. Chép dữ liệu cũ sang theo từng lô.
3. Đọc từ cột mới, vẫn ghi cả hai.
4. Ngừng ghi cột cũ.
5. Theo dõi thêm một thời gian rồi mới xoá `phone`.

Nếu chỉ vì cái tên mới đẹp hơn thì mình sẽ không đổi. Nhưng đã phải đổi thì đi thế này, bước nào hỏng cũng lùi lại được một bước. `kubectl rollout undo` chỉ đưa code về, còn cột đã `DROP` thì dữ liệu mất theo. API và message giữa các service cũng vậy: thêm field lúc nào cũng được, xoá field thì phải đợi mọi bên ngừng dùng.

## Khi rolling chưa đủ yên tâm

Phần lớn bản deploy cứ rolling là được. Còn thay đổi như cách tính tiền thì nên để ít người gặp trước. Canary đưa chừng 5% traffic sang bản mới, so với bản cũ trong cùng khoảng thời gian:

```mermaid
flowchart LR
  A["Canary 5% traffic"] --> C{"So với bản cũ:<br/>5xx, p99, burn rate"}
  C -->|"tốt sau N phút"| D["25%, 50%, 100%"]
  C -->|"xấu"| R["Trọng số về 0"]
```

Số để dừng phải viết ra từ trước, ví dụ tỉ lệ 5xx cao hơn bản cũ 0,5 điểm phần trăm, hoặc p99 quá 1,2 lần. Burn rate là tỉ lệ lỗi chia cho phần lỗi mà SLO cho phép: SLO 99,9% cho lỗi 0,1%, canary lỗi 0,5% thì burn rate là 5. Cũng nên tính xem có đủ request để kết luận không. Service 20 request mỗi giây, canary 1% trong mười phút chỉ được 120 request, một lỗi đã là 0,8%.

Cần quay về trong vài giây thì blue-green hợp hơn: dựng cả cụm mới bên cạnh, đổi router sang, hỏng thì đổi lại. Bạn trả gấp đôi máy trong lúc chuyển, và database vẫn chỉ có một. Feature flag thì đưa code lên trước mà giấu tính năng đi, bật dần cho từng nhóm người dùng. Nhớ hẹn ngày xoá flag, để lâu chẳng ai dám đụng vào nữa.

## Bài tập

### Bài 1: Đếm pod trong rolling update

Deployment `replicas: 10` để mặc định `maxSurge: 25%`, `maxUnavailable: 25%`. Lúc rollout có tối đa bao nhiêu pod, tối thiểu bao nhiêu pod còn phục vụ? Service đang chạy 80% CPU thì có nên giữ mặc định không?

::::deep[Lời giải Bài 1]
25% của 10 là 2,5. `maxSurge` làm tròn lên thành 3, `maxUnavailable` làm tròn xuống thành 2. Vậy tối đa 13 pod và tối thiểu 8 pod phục vụ.

Ở 80% CPU, 8 pod gánh phần của 10 là mỗi pod lên 100%. Đổi sang `maxSurge: 1, maxUnavailable: 0` để lúc nào cũng đủ 10.

Đổi lại, mỗi lần chỉ thay một pod và phải đợi nó sẵn sàng, nên rollout dài khoảng 10 lần khởi động. Cluster không còn chỗ cho pod thứ 11 thì rollout đứng yên.
::::

### Bài 2: Tách cột `full_name`

Bảng `customer` có `full_name`, yêu cầu mới cần `first_name` và `last_name`, service chạy rolling 6 pod. AI đề xuất một migration duy nhất đi cùng bản code mới: thêm hai cột, chép dữ liệu, xoá `full_name`. Viết lại kế hoạch, ghi rõ ở mỗi release thì lùi được về đâu.

::::deep[Lời giải Bài 2]
Làm như đề xuất thì pod cũ lỗi ngay vì `full_name` mất, và không có đường lùi. Chia ra:

1. R1: thêm hai cột nullable, code ghi cả ba cột, vẫn đọc `full_name`. Lùi về R0 được.
2. R2: job tách tên cho các dòng cũ (`WHERE first_name IS NULL`), ghi log những tên tách không chắc. Lùi được.
3. R3: đọc từ hai cột mới, đặt sau feature flag, vẫn ghi cả ba. Lùi về R2 được.
4. R4: ngừng ghi `full_name`. Từ đây chỉ lùi được về R3.
5. R5: sau một tuần theo dõi thì xoá `full_name`. Trước đó phải chuyển hết báo cáo, ETL, CDC còn đọc cột này.
::::

Chưa quen với pod, Service và probe thì đọc [Kubernetes cho backend dev](https://steelreed.com/posts/kubernetes-cho-backend-dev/) trước.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| rolling update | /ˈroʊ.lɪŋ ˈʌp.deɪt/ | thay dần từng pod | "A rolling update replaces pods a few at a time." |
| canary release | /kəˈner.i rɪˈliːs/ | thả bản mới cho một phần nhỏ trước | "We send five percent of traffic to the canary first." |
| blue-green deployment | /bluː ɡriːn dɪˈplɔɪ.mənt/ | hai cụm, đổi router một lần | "Blue-green gives instant rollback at the cost of double capacity." |
| feature flag | /ˈfiː.tʃɚ flæɡ/ | công tắc bật tắt tính năng | "We deploy behind a feature flag and release separately." |
| expand and contract | /ɪkˈspænd ənd kənˈtrækt/ | mở rộng rồi thu gọn schema | "Renaming a column takes several releases with expand and contract." |
| backward compatible | /ˈbæk.wɚd kəmˈpæt.ə.bəl/ | tương thích với bản cũ | "Every migration must be backward compatible with the previous release." |
| readiness probe | /ˈred.i.nəs proʊb/ | kiểm tra sẵn sàng nhận traffic | "A failing readiness probe removes the pod from the service." |
| graceful shutdown | /ˈɡreɪs.fəl ˈʃʌt.daʊn/ | tắt êm | "Graceful shutdown lets in-flight requests finish." |
| disruption budget | /dɪsˈrʌp.ʃən ˈbʌdʒ.ɪt/ | giới hạn số pod bị gỡ | "The disruption budget keeps at least three pods during a node drain." |
| burn rate | /bɝːn reɪt/ | tốc độ đốt error budget | "We roll back automatically if the burn rate exceeds ten." |
