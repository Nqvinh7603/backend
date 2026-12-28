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

Chạy bản mới (green) ở port khác, cạnh bản đang phục vụ (blue). Green khoẻ thì đổi upstream Nginx và reload. Giữ blue chạy thêm để rollback bằng cách đổi ngược lại.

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

## 1. Bốn bước chuyển từ port 8081 sang 8082

Blue ở port 8081 vẫn phục vụ người dùng trong lúc green khởi động.

1. `docker compose up -d app-green` với image tag mới.
2. Chờ `curl -fsS localhost:8082/actuator/health/readiness` trả OK.
3. Ghi `server 127.0.0.1:8082;` vào file upstream, rồi `nginx -t && nginx -s reload`.
4. Theo dõi lỗi 5–10 phút, ổn mới dừng blue.

Nếu lỗi 500 tăng ở bước 4, ghi lại `8081` vào upstream và reload. Việc này mất vài giây vì blue vẫn đang chạy. Script đầy đủ ở bài [Deploy Spring Boot lên VPS Linux](https://steelreed.com/posts/deploy-spring-boot-vps-systemd-nginx/).

## 2. RAM và job định kỳ khi hai bản cùng chạy

Lúc deploy, máy phải chứa hai JVM. Đặt `-Xmx` sao cho cả hai vừa RAM, nếu không Linux có thể kill một bản. Job `@Scheduled` cũng có thể chạy ở cả hai bản, nên cần khoá như ShedLock.

Cách này không chống được máy hỏng: VPS chết thì cả hai bản cùng chết.

## 3. Migration phải chạy được với cả blue và green

Hai bản dùng chung một PostgreSQL. Bản này chỉ thêm cột mới, còn cột cũ để bản sau xoá, khi không còn cần rollback về code dùng nó. Chi tiết ở [migration khi deploy](https://steelreed.com/interview/devops/db-migration-during-rolling-deploy/).

## Câu hỏi nối tiếp

- **Request đang chạy ở blue có bị cắt không?** Không. Sau `reload`, worker Nginx cũ xử lý xong request rồi mới thoát.
- **Khi nào thôi dùng cách này?** Khi cần nhiều máy hoặc tự co giãn. Lúc đó dùng load balancer với nhiều VM, hoặc Kubernetes.
- **Bẫy:** Migration của green xoá luôn một cột thì đổi Nginx về blue cũng không hết lỗi, vì code của blue vẫn đọc cột đó.
