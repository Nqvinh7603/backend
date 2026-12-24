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

**Rolling** thay dần từng pod (rẻ), **blue-green** chuyển **toàn bộ traffic một lần** (rollback trong giây, tốn gấp đôi), **canary** cho **1–5% người dùng** dùng bản mới rồi tăng dần theo số đo.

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
3. Mọi cách cần tương thích ngược.

## 1. Ba chiến lược so với nhau thế nào?

Giống đổi món ăn ở nhà hàng: thay dần từng bàn (rolling), đổi cả thực đơn một lần nhưng giữ bếp cũ để quay lại (blue-green), cho vài bàn nếm thử trước (canary).

| | Rolling | Blue-green | Canary |
|---|---|---|---|
| Chi phí | thấp | gấp đôi lúc chuyển | thấp – vừa |
| Rollback | phút | giây | giây |
| Số người gặp lỗi | tăng dần theo pod | 100% ngay | chỉ % canary |

## 2. Canary cho service thanh toán làm thế nào?

- Tăng **5% → 25% → 50% → 100%**, mỗi bước 10–15 phút (Argo Rollouts, Flagger).
- So bản mới với bản cũ: tỉ lệ lỗi 5xx, latency, và **chỉ số nghiệp vụ** như tỉ lệ thanh toán thành công.
- Vượt ngưỡng thì **tự rollback**.

## 3. Feature flag khác gì?

Feature flag **tách deploy khỏi release**: code đã lên production nhưng tính năng bật/tắt bằng cấu hình trong vài giây. Đổi lại, mỗi flag là thêm một nhánh code phải test và phải dọn khi xong.

## Câu hỏi nối tiếp

- **Blue-green với DB thế nào?** Hai cụm thường dùng chung DB, nên thay đổi schema vẫn phải làm từng bước.
- **Kết hợp thế nào?** Canary bắt lỗi kỹ thuật, feature flag kiểm soát rủi ro nghiệp vụ.
- **Bẫy:** "Blue-green không downtime nên khỏi cần tương thích ngược." Vẫn cần, vì DB và message là chung.
