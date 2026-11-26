---
title: "Rolling, blue-green và canary khác nhau thế nào? Feature flag giúp gì cho deploy?"
level: mid
access: pro
order: 170
tags: [deployment, canary, blue-green, feature-flag]
posts: [chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, db-migration-during-rolling-deploy, logs-metrics-traces-incident-debug]
---

## Trả lời ngắn

Rolling thay dần pod cũ bằng pod mới, rẻ nhưng hai phiên bản cùng chạy và rollback chậm. Blue-green dựng sẵn cả cụm mới rồi chuyển toàn bộ traffic một lần, rollback tức thì nhưng tốn gấp đôi tài nguyên. Canary đưa một phần nhỏ traffic (1–5%) sang bản mới, so số đo với bản cũ rồi tăng dần, giảm phạm vi ảnh hưởng nhưng cần observability tốt. Feature flag tách deploy khỏi release: code lên production ở trạng thái tắt, bật dần theo người dùng.

## Giải thích sâu

### Chọn cái nào

| | Rolling | Blue-green | Canary |
|---|---|---|---|
| Chi phí hạ tầng | Thấp | Gấp đôi lúc chuyển | Thấp – vừa |
| Rollback | Rollout lại, phút | Đổi router, giây | Dừng, giây |
| Phạm vi lỗi | Tăng dần theo pod | 100% ngay khi chuyển | Chỉ % canary |
| Cần | Probe chuẩn | Hai môi trường, smoke test | Metric, chia traffic theo trọng số |

Mọi chiến lược đều có lúc hai phiên bản chạy song song (hoặc cùng dùng một DB), nên schema và API phải tương thích ngược.

### Canary tự động cho service quan trọng (ví dụ thanh toán)

- Bước 5% → 25% → 50% → 100%, mỗi bước 10–15 phút, dùng Argo Rollouts hoặc Flagger.
- Tín hiệu so canary với baseline: tỉ lệ lỗi 5xx, latency p99, và chỉ số nghiệp vụ (tỉ lệ thanh toán thành công), không chỉ CPU.
- Vượt ngưỡng là tự rollback; cần đủ traffic để có ý nghĩa thống kê, giờ thấp điểm có thể kéo dài bước.
- Định tuyến dính (sticky) theo user để một người không nhảy qua lại giữa hai phiên bản.

### Feature flag

Lợi: bật/tắt trong vài giây không cần deploy, bật cho nhóm nội bộ trước, kill switch khi sự cố. Cái giá: mỗi flag nhân đôi nhánh code cần test, flag cũ thành nợ kỹ thuật; cần hạn sử dụng và dọn định kỳ.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Blue-green với DB thế nào?" — thường dùng chung một DB, nên migration vẫn phải expand/contract.
- Ý ghi điểm: kết hợp — deploy canary để bắt lỗi kỹ thuật, feature flag để kiểm soát rủi ro nghiệp vụ.
- Dark launch / shadow traffic: nhân bản request thật sang bản mới mà bỏ qua response, hợp cho thay đổi đọc.
- **Hiểu lầm thường gặp:** blue-green không có downtime nên không cần tương thích ngược; vẫn cần, vì connection, message và DB là chung.
