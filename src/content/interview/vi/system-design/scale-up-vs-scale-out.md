---
title: "Scale up và scale out khác nhau thế nào? Khi nào chọn cái nào?"
level: junior
access: pro
order: 410
subtopic: scale-reliability
tags: [scalability]
posts: [nguyen-tac-scalability-performance-availability]
related: [p99-latency-vs-average, overload-protection-traffic-spike]
quiz:
  question: "App lưu session trong RAM của từng instance. Muốn scale out sau load balancer, cần đổi gì trước?"
  options:
    - "Đưa session ra Redis hoặc dùng JWT để app stateless"
    - "Nâng RAM từng máy để giữ được nhiều session hơn"
    - "Không cần đổi gì, load balancer tự đồng bộ session"
    - "Shard database trước rồi mới thêm instance app"
  answer: 0
  why: "Scale out cần mọi instance xử lý được mọi request, nên state phải ra khỏi RAM của từng máy. Nâng RAM là scale up; load balancer không đồng bộ session giữa các máy."
  wrong:
    - "Đó là scale up. Session vẫn nằm riêng từng máy, request sang instance khác là mất đăng nhập."
    - "Load balancer chỉ chuyển request. Giỏi lắm nó ghim client vào một máy bằng sticky session, không chép session sang máy khác."
    - "Shard DB giải quyết DB quá lớn, không liên quan tới session nằm trong RAM của app."
---

## Trả lời ngắn

Scale up là nâng cấu hình một máy, đơn giản nhưng có trần. Scale out là thêm máy rồi chia tải, đi được xa hơn nhưng app phải stateless.

```mermaid
flowchart TD
  A["Tầng app stateless"] -->|"scale out sớm"| N["Thêm instance sau LB"]
  D["Database"] --> Q["Tối ưu query, index"]
  Q --> U["Scale up"]
  U --> R["Read replica, cache"]
  R --> S["Shard sau cùng"]
```

**3 ý phải nói:**

1. Scale up có trần, vẫn một điểm chết.
2. Scale out cần stateless.
3. App scale out sớm, DB scale up lâu nhất.

## 1. Đổi sang máy 16 core hay chạy bốn máy 4 core

Giờ cao điểm, CPU của máy 4 core đứng ở 100%. Đổi sang máy 16 core thì code giữ nguyên, nhưng cỡ máy có giới hạn, và máy đó hỏng là cả hệ thống dừng.

Chạy bốn máy 4 core sau load balancer cũng được 16 core, mất một máy vẫn còn ba. Đổi lại, bạn phải lo chuyện của hệ phân tán, như session và job chạy trùng. Với tầng app nên chọn cách này từ sớm.

## 2. Session trong RAM cản trở scale out

Người dùng đăng nhập ở máy A, request sau vào máy B. Máy B không có session đó nên bắt đăng nhập lại. Load balancer chỉ chuyển request, nó không chép session giữa các máy. Đưa session ra Redis hoặc dùng JWT thì app thành stateless, máy nào cũng xử lý được mọi request.

## 3. Thứ tự scale database

Database giữ dữ liệu nên khó nhân bản hơn app. Làm theo thứ tự này, bước nào đủ thì dừng:

1. Tối ưu query, thêm index.
2. Scale up.
3. Thêm read replica và cache cho tải đọc.
4. Shard, để sau cùng vì mất join và transaction chung giữa các shard.

## Câu hỏi nối tiếp

- **Scalability khác performance chỗ nào?** Performance là một request nhanh cỡ nào. Scalability là giữ được tốc độ đó khi tải tăng.
- **Scale up có downtime không?** Thường có, vì phải khởi động lại máy hoặc chuyển sang máy mới.
- **Bẫy:** Shard sớm vì nghĩ scale out luôn tốt hơn thì mất transaction chung, trong khi một DB cấu hình mạnh vẫn chịu được tải rất lâu.
