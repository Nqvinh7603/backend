---
status: hidden
title: "Những lệnh Docker nào bạn dùng hằng ngày, và dùng để làm gì?"
level: junior
access: pro
order: 330
subtopic: docker
tags: [docker, cli]
posts: [docker-cho-spring-boot]
related: [docker-image-container-registry, dockerfile-basics-instructions, docker-compose-when-to-use]
quiz:
  question: "Container vừa chết, `docker ps -a` cho thấy exit code 137. Điều này gợi ý gì?"
  options:
    - "App kết thúc bình thường sau khi chạy xong việc"
    - "Image không tồn tại nên Docker không chạy được container"
    - "App ném exception lúc khởi động rồi tự thoát"
    - "Process bị SIGKILL, thường do vượt giới hạn bộ nhớ"
  answer: 3
  why: "137 = 128 + 9 (SIGKILL): process bị giết từ ngoài, hay gặp nhất là OOM; `docker inspect` cho biết có OOMKilled không. App tự thoát vì exception thường ra exit code 1."
  wrong:
    - "Kết thúc bình thường thì exit code là 0."
    - "Thiếu image thì Docker báo lỗi ngay lúc pull và không tạo container, nên không có exit code 137."
    - "App tự thoát vì exception thường trả exit code 1; 137 là bị kill từ bên ngoài."
---

## Trả lời ngắn

Chia lệnh theo việc: **image** (`build`, `pull`, `push`), **container** (`run`, `ps`, `stop`, `rm`), **gỡ lỗi** (`logs`, `inspect`, `exec`, `stats`), **dọn dẹp** (`system df`, `prune`). Quan trọng nhất là **chẩn đoán được container lỗi**.

```mermaid
flowchart TD
  A["docker ps -a<br/>còn sống? exit code?"] --> B["docker logs<br/>in gì trước khi chết?"]
  B --> C["docker inspect<br/>env, mount, OOMKilled"]
  C --> D["docker exec -it sh<br/>vào trong thử"]
  D --> E["docker stats<br/>CPU, RAM so giới hạn"]
```


**3 ý phải nói:**

1. `run -d -p -e --name` để chạy.
2. Gỡ lỗi: `ps -a`, `logs`, `inspect`.
3. Exit code 137 là bị SIGKILL.

## 1. Chạy và quản lý container?

Giống dùng máy giặt: chọn chương trình rồi bấm chạy (`run`), xem máy nào đang chạy (`ps`), dừng (`stop`), dọn đi (`rm`).

```bash
docker build -t shop/order:1.4.0 .
docker run -d --name order -p 8080:8080 -e SPRING_PROFILES_ACTIVE=dev shop/order:1.4.0
docker ps -a         # cả container đã dừng
docker stop order    # gửi SIGTERM, 10 giây sau mới SIGKILL
docker rm order
```

## 2. Container lỗi thì xem gì?

| Lệnh | Trả lời câu hỏi |
|---|---|
| `docker ps -a` | còn sống không, exit code bao nhiêu |
| `docker logs --tail 200 order` | app in gì trước khi chết |
| `docker inspect order` | biến môi trường, mount, `OOMKilled` |
| `docker exec -it order sh` | vào trong xem file, thử gọi mạng |
| `docker stats` | CPU, RAM so với giới hạn |

Exit code **137** = bị SIGKILL, thường do vượt RAM; **143** = nhận SIGTERM rồi thoát; **1** thường là app tự thoát vì lỗi.

## 3. Dọn dẹp an toàn?

Xem `docker system df` trước, rồi `docker system prune` để xoá container đã dừng, image không tag và build cache.

## Câu hỏi nối tiếp

- **`stop` khác `kill`?** `stop` gửi SIGTERM rồi chờ; `kill` gửi SIGKILL ngay, app không kịp dọn.
- **Docker Compose dùng lệnh nào?** `docker compose` (v2); bản `docker-compose` v1 đã ngừng hỗ trợ.
- **Exit 137 mà `OOMKilled` là `false`?** Bị `docker kill`, hoặc `docker stop` chờ hết 10 giây vì app không xử lý SIGTERM.
- **Bẫy:** "`docker system prune -a --volumes` cho sạch." Nó xoá mọi image và volume không gắn container nào: Docker 23+ chỉ volume vô danh, bản cũ hơn xoá cả named volume chứa dữ liệu database.
