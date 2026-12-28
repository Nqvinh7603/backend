---
status: hidden
title: "Rolling, blue-green và canary khác nhau thế nào? Feature flag giúp gì cho deploy?"
level: mid
access: pro
order: 990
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
  wrong:
    - "Blue-green chuyển toàn bộ traffic một lần, nên nếu có lỗi thì mọi người dùng cùng gặp."
    - "Rollback của rolling phải thay lại từng pod, chậm hơn blue-green. Nó cũng không tăng dần theo metric."
    - "Feature flag chỉ bật tắt tính năng trong code đã deploy. Bản mới vẫn phải được đưa ra bằng một cách deploy nào đó."
---

## Trả lời ngắn

Rolling thay dần từng pod, rẻ. Blue-green chuyển hết traffic một lần, quay lại nhanh. Canary cho 1–5% người dùng thử trước rồi tăng theo số đo.

```mermaid
flowchart TD
  Q["Cần gì nhất?"] -->|"rẻ, đơn giản"| R["Rolling"]
  Q -->|"rollback tức thì"| B["Blue-green"]
  Q -->|"giới hạn phạm vi lỗi"| C["Canary 1–5%"]
  C -->|"metric tốt"| U["Tăng dần tới 100%"]
  C -->|"metric xấu"| X["Tự rollback"]
```

**3 ý phải nói:**

1. Canary giới hạn số người gặp lỗi.
2. Blue-green rollback nhanh nhất.
3. Cách nào cũng cần tương thích ngược.

## 1. So sánh rolling, blue-green và canary

Rolling update đổi pod thứ nhất trong bốn pod là khoảng 25% request đã vào bản mới. Pod mới qua readiness probe là Kubernetes thay tiếp, không xem tỉ lệ thanh toán có tụt không. Quay lại thì thay ngược từng pod, mất vài phút.

Blue-green dựng thêm bốn pod bản mới bên cạnh rồi chuyển hết traffic sang. Hỏng thì chuyển về trong vài giây, nhưng trước đó mọi người dùng đều dính lỗi, và tốn tiền hai cụm.

Canary chia traffic ở ingress hoặc service mesh nên bản mới chỉ nhận 5%. Service thường thì rolling là đủ, thanh toán thì chọn canary.

## 2. Canary cho service thanh toán

Tăng 5% → 25% → 50% → 100%, mỗi bước 10–15 phút. Argo Rollouts hoặc Flagger so bản mới với bản cũ về lỗi 5xx, latency và tỉ lệ thanh toán thành công, vượt ngưỡng thì tự rollback.

Đừng bỏ số cuối: cổng thanh toán từ chối thẻ mà API vẫn trả 200 thì biểu đồ 5xx không nhúc nhích.

## 3. Feature flag tách deploy khỏi release

Code của tính năng mới lên production ở trạng thái tắt. Bật hay tắt chỉ là đổi cấu hình trong vài giây. Bù lại mỗi flag thêm một nhánh code phải test và dọn.

## Câu hỏi nối tiếp

- **Blue-green với DB thế nào?** Hai cụm thường dùng chung DB, nên schema vẫn phải đổi từng bước.
- **Kết hợp canary với flag?** Canary bắt lỗi kỹ thuật của bản mới, flag quyết định ai thấy tính năng.
- **Bẫy:** Dùng blue-green rồi bỏ qua tương thích ngược thì lúc chuyển về, bản cũ đọc phải dữ liệu và message do bản mới ghi, và lỗi.
