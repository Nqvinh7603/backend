---
status: hidden
title: "Chỉ có một VPS, không Kubernetes: deploy blue-green bằng Docker Compose sau Nginx và rollback trong vài giây thế nào?"
level: senior
access: pro_only
order: 1000
subtopic: delivery
tier: extended
tags: [deployment, blue-green, docker-compose, nginx]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [blue-green-vs-canary-deployment, docker-compose-when-to-use, db-migration-during-rolling-deploy]
quiz:
  question: "Đã chuyển Nginx sang bản green. 5 phút sau lỗi 500 tăng. Rollback nhanh nhất là gì?"
  options:
    - "Build lại image bản cũ từ tag Git rồi deploy như thường"
    - "Restore database từ backup đêm qua để về trạng thái cũ"
    - "Tắt Nginx để chặn lỗi trong lúc tìm nguyên nhân"
    - "Trỏ upstream về blue vẫn đang chạy, `nginx -s reload`"
  answer: 3
  why: "Blue vẫn chạy nên rollback chỉ là đổi upstream và reload, vài giây, không rớt request. Build lại tốn nhiều phút; restore DB mất dữ liệu mới."
  wrong:
    - "Build lại mất nhiều phút trong khi lỗi 500 vẫn tăng, mà bản cũ thì đang chạy sẵn."
    - "Lỗi đến từ bản code mới, không phải từ dữ liệu; restore còn làm mất mọi thứ ghi từ đêm qua."
    - "Tắt Nginx là sập cả site, mọi request đều lỗi thay vì chỉ một phần."
---

## Trả lời ngắn

Chạy **hai bản** cạnh nhau: **blue** (đang phục vụ) và **green** (bản mới), mỗi bản một port. Green **khoẻ** rồi mới đổi upstream Nginx và `reload`. Blue **chạy thêm** một lúc: rollback là đổi ngược lại.

```mermaid
flowchart TD
  U["Người dùng"] --> N["Nginx :443"]
  N -->|"upstream hiện tại"| B["blue :8081, bản cũ"]
  N -.->|"sau khi health OK"| G["green :8082, bản mới"]
  B --> D["Cùng một PostgreSQL"]
  G --> D
```

**3 ý phải nói:**

1. Health check green trước khi đổi.
2. `nginx -s reload` không rớt request.
3. Migration hợp cả hai bản.

## 1. Các bước deploy?

Giống đổi ca bảo vệ: người mới đến, kiểm xong mới bàn giao, người cũ chưa về ngay.

1. `docker compose up -d app-green` với image tag mới.
2. Chờ `curl -fsS localhost:8082/actuator/health/readiness` trả OK.
3. Ghi `server 127.0.0.1:8082;` vào file upstream, `nginx -t && nginx -s reload`.
4. Theo dõi lỗi 5–10 phút, rồi mới dừng blue.

Script đầy đủ ở bài [Deploy Spring Boot lên VPS Linux](https://steelreed.com/posts/deploy-spring-boot-vps-systemd-nginx/).

## 2. Đánh đổi trên một máy?

| Lợi | Giá |
|---|---|
| Rollback vài giây | RAM gấp đôi lúc deploy |
| Không cần Kubernetes | máy chết là cả hai chết |
| Thử bản mới trên port riêng | job định kỳ có thể chạy hai lần |

Đặt `-Xmx` cho cả hai bản vừa RAM; job định kỳ cần khoá (ShedLock).

## 3. Database thì sao?

Hai bản dùng chung một DB, nên migration phải **tương thích ngược**: thêm cột trước, xoá cột ở bản sau. Chi tiết ở [migration khi deploy](https://steelreed.com/interview/devops/db-migration-during-rolling-deploy/).

## Câu hỏi nối tiếp

- **Request đang chạy ở blue có bị cắt?** Không: `reload` để worker cũ xử lý xong request rồi mới thoát.
- **Khi nào thôi dùng cách này?** Cần nhiều máy, tự co giãn, tự thay máy chết: chuyển sang load balancer + nhiều VM, hoặc Kubernetes.
- **Bẫy:** migration xoá cột ngay trong bản green, rollback về blue lỗi vì thiếu cột.
