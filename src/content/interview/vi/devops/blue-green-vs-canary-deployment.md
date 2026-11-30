---
title: "Rolling, blue-green và canary khác nhau thế nào? Feature flag giúp gì cho deploy?"
level: mid
access: pro
order: 630
subtopic: delivery
tags: [deployment, canary, blue-green, feature-flag]
posts: [chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, db-migration-during-rolling-deploy, logs-metrics-traces-incident-debug]
---

## Trả lời ngắn

**Rolling** thay dần pod cũ bằng pod mới: rẻ, nhưng hai phiên bản cùng chạy và rollback chậm. **Blue-green** dựng sẵn cả cụm mới rồi chuyển **toàn bộ traffic một lần**: rollback tức thì nhưng tốn gấp đôi tài nguyên. **Canary** đưa **1–5% traffic** sang bản mới, so số đo rồi tăng dần: giảm phạm vi lỗi nhưng cần observability tốt. **Feature flag** tách deploy khỏi release.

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

## Tóm tắt

- Rolling rẻ, blue-green rollback nhanh, canary giới hạn phạm vi lỗi.
- Mọi chiến lược đều cần tương thích ngược.
- Canary tự động: so metric kỹ thuật và nghiệp vụ, tự rollback.
- Feature flag tách deploy khỏi release, nhưng phải dọn.

## Câu hỏi nối tiếp

- **Blue-green với DB thế nào?** Thường dùng chung một DB, nên migration vẫn phải expand/contract.
- **Kết hợp thế nào?** Canary bắt lỗi kỹ thuật, feature flag kiểm soát rủi ro nghiệp vụ.
- **Bẫy:** "Blue-green không downtime nên khỏi cần tương thích ngược." Vẫn cần, vì connection, message và DB là chung.

::::deep[Dark launch và shadow traffic]
Nhân bản request thật sang bản mới nhưng **bỏ qua response** của nó: người dùng vẫn nhận kết quả từ bản cũ, còn bản mới chạy dưới tải thật để so latency, lỗi và kết quả. Hợp cho thay đổi **chỉ đọc** (thuật toán tìm kiếm, gợi ý). Với thao tác ghi thì nguy hiểm, vì bản mới sẽ ghi dữ liệu hoặc gọi bên thứ ba lần nữa.
::::
