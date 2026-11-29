---
title: "Những lệnh Docker nào bạn dùng hằng ngày, và dùng để làm gì?"
level: junior
access: free
order: 230
subtopic: docker
tags: [docker, cli]
posts: [docker-cho-spring-boot]
related: [docker-image-container-registry, dockerfile-basics-instructions, docker-compose-when-to-use]
---

## Trả lời ngắn

Chia theo vòng đời: **image** (`build`, `pull`, `push`, `images`), **container** (`run`, `ps`, `stop`, `rm`), **xem và gỡ lỗi** (`logs`, `exec`, `inspect`, `stats`), **dọn dẹp** (`system df`, `prune`), và **nhiều container** bằng `docker compose`. Người phỏng vấn muốn nghe bạn biết **chẩn đoán một container lỗi** chứ không chỉ thuộc tên lệnh.

## 1. Làm việc với image?

```bash
docker build -t shop/order:1.4.0 .          # build từ Dockerfile ở thư mục hiện tại
docker images                               # liệt kê image local
docker pull postgres:18                     # tải từ registry
docker tag shop/order:1.4.0 ghcr.io/acme/order:1.4.0
docker push ghcr.io/acme/order:1.4.0        # cần docker login trước
```

## 2. Chạy và quản lý container?

```bash
docker run -d --name order -p 8080:8080 -e SPRING_PROFILES_ACTIVE=dev shop/order:1.4.0
docker ps            # đang chạy;  docker ps -a: cả container đã dừng
docker stop order    # gửi SIGTERM, hết 10 giây mới SIGKILL
docker rm order      # xoá container (thêm -f nếu đang chạy)
docker run --rm -it eclipse-temurin:25-jre bash   # chạy thử, thoát là tự xoá
```

## 3. Container lỗi thì xem gì?

| Lệnh | Trả lời câu hỏi |
|---|---|
| `docker ps -a` | Container còn sống không, exit code bao nhiêu |
| `docker logs -f --tail 200 order` | App in ra gì trước khi chết |
| `docker inspect order` | Biến môi trường, mount, network, `State.OOMKilled` |
| `docker exec -it order sh` | Vào trong xem file, thử gọi mạng (image có shell) |
| `docker stats` | CPU, RAM đang dùng so với giới hạn |

Exit code **137** = bị SIGKILL (thường do vượt giới hạn RAM), **143** = nhận SIGTERM rồi thoát.

## 4. Dọn dẹp thế nào cho an toàn?

```bash
docker system df            # cái gì đang chiếm ổ đĩa
docker image prune          # xoá image "dangling" (không tag)
docker system prune         # + container đã dừng, network không dùng, build cache
docker volume prune         # chỉ xoá volume ẩn danh không dùng; -a mới xoá cả volume có tên
```

## Tóm tắt

- Image: `build`, `tag`, `push`, `pull`.
- Container: `run -d -p -e --name`, `ps`, `stop`, `rm`.
- Gỡ lỗi: `logs`, `inspect`, `exec`, `stats`, đọc exit code.
- Dọn: `system df` trước, `prune` có chọn lọc; cẩn thận với volume.

## Câu hỏi nối tiếp

- **`docker stop` khác `docker kill`?** `stop` gửi SIGTERM rồi chờ; `kill` gửi SIGKILL ngay, app không kịp dọn.
- **Image distroless không có shell thì debug sao?** `docker debug` (Docker Desktop) hoặc chạy một container công cụ chung network/PID: `docker run -it --network container:order --pid container:order nicolaka/netshoot`.
- **Bẫy:** "`docker system prune -a --volumes` để dọn cho sạch." Lệnh này xoá cả volume chứa dữ liệu database local.

::::deep[docker compose: các lệnh đi kèm]
```bash
docker compose up -d                 # tạo và chạy mọi service trong compose.yaml
docker compose ps                    # trạng thái từng service
docker compose logs -f order         # log một service
docker compose exec db psql -U app   # chạy lệnh trong container đang chạy
docker compose up -d --build order   # build lại và thay riêng service order
docker compose down                  # dừng và xoá container, network; giữ volume
```

Lệnh là `docker compose` (plugin Compose v2), không còn `docker-compose` viết liền: bản Python v1 đã ngừng hỗ trợ từ 2023.
::::
