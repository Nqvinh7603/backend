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

Chạy container thì `build`, `run`, `ps`, `stop`, `rm`. Nó chết thì `ps -a` xem exit code, `logs` xem app in gì, `inspect` xem `OOMKilled`. Đĩa đầy thì `system df` rồi `prune`.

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

## 1. Chạy container từ `build` tới `rm`

Năm lệnh dưới đi hết vòng đời một container ở máy dev. `-d` là chạy nền, `-p` nối cổng ra máy bạn, `-e` truyền biến môi trường, `--name` để lệnh sau khỏi chép ID.

```bash
docker build -t shop/order:1.4.0 .
docker run -d --name order -p 8080:8080 -e SPRING_PROFILES_ACTIVE=dev shop/order:1.4.0
docker ps -a         # cả container đã dừng
docker stop order    # gửi SIGTERM, 10 giây sau mới SIGKILL
docker rm order
```

## 2. Tìm lý do container bị dừng

Đừng `rm` vội, xoá container là mất luôn log. Tra theo thứ tự này:

| Lệnh | Cho biết |
|---|---|
| `docker ps -a` | còn sống không, exit code bao nhiêu |
| `docker logs --tail 200 order` | app in gì trước khi chết |
| `docker inspect order` | biến môi trường, mount, `OOMKilled` |
| `docker exec -it order sh` | file và mạng bên trong, khi container còn chạy |
| `docker stats` | CPU, RAM so với giới hạn |

Exit code 1 thường là app tự thoát vì lỗi, đọc log là ra. 137 là 128 + 9, tức bị SIGKILL, hay gặp nhất do vượt RAM. 143 là nhận SIGTERM rồi thoát.

## 3. Dọn đĩa bằng `docker system prune`

`docker system df` cho biết thứ gì đang chiếm chỗ. Sau đó `docker system prune` xoá container đã dừng, network không ai dùng, image không tag và build cache. Volume thì nó để yên.

## Câu hỏi nối tiếp

- **`stop` khác `kill`?** `stop` gửi SIGTERM rồi chờ; `kill` gửi SIGKILL ngay, app không kịp dọn.
- **Docker Compose dùng lệnh nào?** `docker compose` (v2); bản `docker-compose` v1 đã ngừng hỗ trợ.
- **Exit 137 mà `OOMKilled` là `false`?** Bị `docker kill`, hoặc `docker stop` chờ hết 10 giây vì app không xử lý SIGTERM.
- **Bẫy:** Thêm `-a --volumes` vào `prune` là xoá cả image và volume không container nào dùng. Từ Docker 23 chỉ mất volume vô danh, bản cũ hơn xoá cả named volume chứa database.
