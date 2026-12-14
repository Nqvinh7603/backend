---
title: "Chiến lược deploy: rolling, blue-green, canary, feature flag và zero-downtime trên Kubernetes"
description: "So sánh recreate, rolling, blue-green, canary, shadow và feature flag theo rollback, chi phí và tương thích database; migration expand/contract để hai phiên bản chạy song song; Kubernetes tối thiểu cho backend dev (probe, maxSurge/maxUnavailable, resources, PodDisruptionBudget), graceful shutdown và health group của Spring Boot, và cần nhìn gì khi chạy canary."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [deployment, kubernetes, canary, blue-green, expand-contract, readiness-probe]
---

:::summary
```mermaid
flowchart LR
  A["Canary 5% traffic"] --> C{"So với bản cũ:<br/>5xx, p99, burn rate"}
  C -->|"tốt sau N phút"| D["25%, 50%, 100%"]
  C -->|"xấu"| R["Trọng số về 0"]
```

- Rolling thay dần từng pod, blue-green đổi cả cụm, canary cho phần nhỏ traffic đi trước.
- Trừ recreate, luôn có lúc **bản cũ và mới chạy cùng nhau**: schema, API phải tương thích hai chiều.
- Expand/contract: thêm cái mới, chạy song song, cuối cùng mới xoá cái cũ.
- Readiness quyết định nhận traffic, liveness quyết định restart; liveness không được kiểm tra database.
- Feature flag tách deploy khỏi release; canary cần tiêu chí dừng bằng số.

**Đọc tiếp nếu:** mỗi lần deploy bạn mất vài request, hoặc sắp đổi schema của một bảng đang có traffic.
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

## 1. Vấn đề

Deploy rolling 6 pod sinh 40–60 lỗi 502: pod mới nhận traffic khi chưa khởi động xong, pod cũ bị giết giữa request. Lần khác, migration đổi tên cột `phone` thành `phone_number`, và 3 pod cũ còn lại lỗi ngay.

## 2. Ý chính

Các chiến lược khác nhau ở tốc độ rollback, số máy tốn thêm, và thời gian hai bản chạy cùng lúc. Hai bản luôn dùng **chung database**, nên "rollback" chỉ đưa code về, không đưa schema về.

| Chiến lược | Rollback | Chi phí thêm | Dùng khi | Không dùng khi |
| --- | --- | --- | --- | --- |
| Recreate | deploy lại bản cũ | 0 | hai bản không thể chạy song song | không chấp nhận downtime |
| **Rolling** | `kubectl rollout undo` | vài pod | mặc định | thay đổi rủi ro cao |
| **Blue-green** | đổi router: vài giây | gấp đôi lúc chuyển | cần rollback tức thì | tài nguyên hạn chế |
| **Canary** | trọng số về 0 | ít | thay đổi rủi ro, traffic đủ lớn | 20 request/giây: 1% không đủ để kết luận |
| **Feature flag** | tắt flag: tức thì | gần 0 | tách deploy khỏi release | flag sống mãi không ai dọn |

### 2.1 Đổi schema khi hai bản chạy cùng lúc thế nào?

**Expand/contract** qua nhiều release: (1) thêm cột mới, code ghi cả hai; (2) backfill dữ liệu cũ; (3) code đọc cột mới; (4) ngừng ghi cột cũ; (5) sau một chu kỳ quan sát mới drop. Migration phải chạy được với **bản code ngay trước nó**. API và message cũng vậy: thêm field thì được, xoá hay đổi nghĩa cần đủ một chu kỳ.

### 2.2 Probe nào kiểm tra gì?

| Probe | Khi fail | Nên kiểm tra |
| --- | --- | --- |
| Startup | quá ngưỡng thì restart | như liveness, cho lâu hơn |
| Readiness | gỡ khỏi Service, **không restart** | nội bộ, cộng dependency mà thiếu nó pod vô dụng |
| Liveness | **restart container** | chỉ trạng thái nội bộ (deadlock, kẹt) |

## 3. Trong Spring Boot và Kubernetes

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

SIGTERM và việc gỡ pod khỏi endpoints xảy ra **song song**; thiếu `preStop` thì pod ngừng nhận kết nối trong khi Ingress vẫn gửi tới. Ngôn ngữ khác: Go cần tự bắt SIGTERM và gọi `server.Shutdown(ctx)`; Node.js gọi `server.close()`.

::::deep[Canary: nhìn gì và khi nào dừng]
So canary với bản cũ **cùng lúc**, theo tín hiệu người dùng thấy được:

| Tín hiệu | Ví dụ ngưỡng dừng |
| --- | --- |
| Tỉ lệ 5xx | canary > bản cũ + 0,5 điểm % |
| p99 latency | canary > 1,2 × bản cũ |
| SLO burn rate | > 10 trong 10 phút |

Burn rate = tỉ lệ lỗi / (1 − SLO): SLO 99,9% cho lỗi 0,1%, canary lỗi 0,5% là burn rate 5. Tính trước số request cần: service 20 request/giây, canary 1% mười phút chỉ được 120 request, một lỗi đã là 0,8%.

Session trong bộ nhớ pod mất khi deploy; đưa ra Redis hoặc JDBC, đừng dựa vào sticky session.
::::

## 4. Làm việc với AI

**Giao cho AI:** viết manifest Deployment, Service, PDB; tách một migration đổi tên cột thành các bước expand/contract; viết query Prometheus cho tiêu chí canary.

**Tự kiểm trong cấu hình AI viết:**

- [ ] Liveness không kiểm tra database hay service khác.
- [ ] Có `preStop` sleep và `terminationGracePeriodSeconds` lớn hơn sleep cộng thời gian shutdown.
- [ ] Không migration nào xoá hay đổi tên cột trong cùng release với code ngừng dùng nó.
- [ ] Service từ 2 pod có PodDisruptionBudget.

## 5. Bài tập

### Bài 1: Đếm pod trong rolling update

Deployment `replicas: 10` dùng mặc định `maxSurge: 25%`, `maxUnavailable: 25%`. Lúc rollout, tối đa bao nhiêu pod, tối thiểu bao nhiêu pod available? Service đang chạy 80% CPU; AI giữ nguyên mặc định. Có nên đổi không?

::::deep[Lời giải Bài 1]
- 25% của 10 là 2,5: `maxSurge` làm tròn **lên** thành 3, `maxUnavailable` làm tròn **xuống** thành 2. Tối đa 13 pod, tối thiểu 8 available.
- Ở 80% CPU, 8 pod gánh tải của 10 là mỗi pod lên 100%. Đổi sang `maxSurge: 1, maxUnavailable: 0`: luôn đủ 10 available.
- Cái giá: mỗi lần thay một pod và chờ ready, rollout lâu khoảng 10 chu kỳ khởi động; cluster hết chỗ cho pod thứ 11 thì rollout đứng yên.
::::

### Bài 2: Tách cột `full_name`

Bảng `customer` có `full_name`; yêu cầu mới cần `first_name` và `last_name`, service chạy rolling 6 pod. AI đề xuất một migration: thêm hai cột, backfill, drop `full_name`, cùng bản code mới. Duyệt và viết kế hoạch release, mỗi bước rollback được về đâu.

::::deep[Lời giải Bài 2]
Một migration như AI đề xuất làm pod cũ lỗi ngay (cột `full_name` mất), và không rollback được. Chia thành:

1. **R1 expand:** thêm hai cột nullable; code ghi cả ba, vẫn đọc `full_name`. Rollback về R0 an toàn.
2. **R2 backfill:** job tách tên cho dòng cũ (`WHERE first_name IS NULL`), log tên tách không chắc. Rollback an toàn.
3. **R3 đổi nguồn đọc:** đọc hai cột mới, vẫn ghi cả ba, sau feature flag. Rollback về R2 an toàn.
4. **R4 ngừng ghi `full_name`:** từ đây chỉ rollback về R3.
5. **R5 contract:** sau một tuần quan sát, drop `full_name`; chuyển báo cáo, ETL, CDC còn đọc cột này trước.
::::

## Tóm tắt

- Rolling mặc định, canary cho thay đổi rủi ro, blue-green khi cần rollback tức thì.
- Hai bản luôn chạy cùng nhau và dùng chung database: expand/contract qua nhiều release.
- Rollback code được, rollback `DROP COLUMN` thì không.
- Readiness gỡ traffic, liveness restart; liveness không kiểm tra database.
- Tắt pod: gỡ endpoints, `preStop`, SIGTERM, chờ request đang chạy.

Đọc thêm: [Kubernetes cho backend dev](/posts/kubernetes-cho-backend-dev).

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

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
