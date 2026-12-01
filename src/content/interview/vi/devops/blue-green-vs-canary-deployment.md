---
title: "Rolling, blue-green và canary khác nhau thế nào? Feature flag giúp gì cho deploy?"
level: mid
access: pro
order: 630
subtopic: delivery
tags: [deployment, canary, blue-green, feature-flag]
posts: [chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, db-migration-during-rolling-deploy, logs-metrics-traces-incident-debug]
quiz:
  question: "Bản mới của service thanh toán có thể có lỗi hiếm. Bạn muốn chỉ một phần nhỏ người dùng gặp lỗi nếu có, rồi tăng dần theo số đo. Chọn cách nào?"
  options:
    - "Blue-green, vì nó chỉ chuyển một phần nhỏ traffic sang cụm mới"
    - "Rolling update, vì rollback của nó nhanh nhất trong ba cách"
    - "Canary: 1–5% traffic sang bản mới, tăng dần nếu metric tốt"
    - "Không cần chiến lược nào: feature flag thay hẳn việc deploy"
  answer: 2
  why: "Canary giới hạn phạm vi lỗi ở vài phần trăm người dùng và tăng dần theo metric. Blue-green chuyển toàn bộ traffic một lần: rollback nhanh nhưng không giới hạn số người gặp lỗi."
---

## Trả lời ngắn

**Rolling** thay dần pod cũ (rẻ), **blue-green** chuyển **toàn bộ traffic một lần** sang cụm mới (rollback trong giây, tốn gấp đôi), **canary** đưa **1–5% traffic** sang bản mới rồi tăng dần theo số đo. **Feature flag** tách deploy khỏi release.

```mermaid
flowchart TD
  Q["Cần gì nhất?"] -->|"rẻ, đơn giản"| R["Rolling"]
  Q -->|"rollback tức thì"| B["Blue-green"]
  Q -->|"giới hạn phạm vi lỗi"| C["Canary 1–5%"]
  C -->|"metric tốt"| U["Tăng dần tới 100%"]
  C -->|"metric xấu"| X["Tự rollback"]
```

**3 ý phải nói:**

1. **Rolling** rẻ nhưng rollback chậm; **blue-green** rollback bằng đổi router; **canary** chỉ để **% nhỏ** người dùng gặp lỗi.
2. Mọi chiến lược đều cần **tương thích ngược**: hai phiên bản dùng chung DB, connection và message.
3. Canary tự động so **metric kỹ thuật và nghiệp vụ** rồi tự rollback; **feature flag** tách deploy khỏi release nhưng phải dọn.

## 1. Ba chiến lược so với nhau thế nào?

| | Rolling | Blue-green | Canary |
|---|---|---|---|
| Chi phí hạ tầng | Thấp | Gấp đôi lúc chuyển | Thấp – vừa |
| Rollback | Rollout lại, phút | Đổi router, giây | Dừng, giây |
| Phạm vi lỗi | Tăng dần theo pod | 100% ngay khi chuyển | Chỉ % canary |
| Cần | Probe chuẩn | Hai môi trường, smoke test | Metric, chia traffic theo trọng số |

Chiến lược nào cũng có lúc **hai phiên bản chạy song song** (hoặc chung một DB), nên schema và API phải **tương thích ngược**.

## 2. Canary tự động cho service quan trọng (thanh toán)?

- Bước **5% → 25% → 50% → 100%**, mỗi bước 10–15 phút, dùng **Argo Rollouts** hoặc **Flagger**.
- So canary với baseline: tỉ lệ 5xx, latency p99, và **chỉ số nghiệp vụ** (tỉ lệ thanh toán thành công), không chỉ CPU.
- Vượt ngưỡng là **tự rollback**; cần đủ traffic để có ý nghĩa thống kê, giờ thấp điểm kéo dài bước.
- **Định tuyến dính** (sticky) theo user để một người không nhảy qua lại giữa hai phiên bản.

## 3. Feature flag được gì, mất gì?

- **Được**: bật/tắt trong vài giây không cần deploy, bật cho nhóm nội bộ trước, **kill switch** khi sự cố.
- **Mất**: mỗi flag nhân đôi nhánh code cần test; flag cũ thành nợ kỹ thuật → cần **hạn sử dụng** và dọn định kỳ.

## Câu hỏi nối tiếp

- **Blue-green với DB thế nào?** Thường dùng chung một DB, nên migration vẫn phải expand/contract.
- **Kết hợp thế nào?** Canary bắt lỗi kỹ thuật, feature flag kiểm soát rủi ro nghiệp vụ.
- **Bẫy:** "Blue-green không downtime nên khỏi cần tương thích ngược." Vẫn cần, vì connection, message và DB là chung.

::::deep[Dark launch và shadow traffic]
Nhân bản request thật sang bản mới nhưng **bỏ qua response** của nó: người dùng vẫn nhận kết quả từ bản cũ, còn bản mới chạy dưới tải thật để so latency, lỗi và kết quả. Hợp cho thay đổi **chỉ đọc** (thuật toán tìm kiếm, gợi ý). Với thao tác ghi thì nguy hiểm, vì bản mới sẽ ghi dữ liệu hoặc gọi bên thứ ba lần nữa.
::::
