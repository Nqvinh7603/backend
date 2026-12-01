---
title: "Docker Compose dùng để làm gì, viết file compose cho Spring Boot + PostgreSQL + Redis thế nào?"
level: junior
access: free
order: 280
subtopic: docker
tags: [docker, docker-compose, local-dev]
posts: [docker-cho-spring-boot, test-spring-boot-slice-va-testcontainers]
related: [docker-image-container-registry, container-vs-virtual-machine, kubernetes-pod-deployment-service]
quiz:
  question: "Trong compose, service `app` có `depends_on: [db]` nhưng vẫn lỗi kết nối DB lúc khởi động. Vì sao, sửa thế nào?"
  options:
    - "`depends_on` bị bỏ qua nếu hai service khác network; thêm network chung"
    - "`depends_on` chỉ lo thứ tự khởi động; thêm healthcheck và `service_healthy`"
    - "Compose khởi động song song bất chấp `depends_on`; phải chạy tay từng cái"
    - "App phải gọi DB bằng `localhost:5432` thay vì tên service `db`"
  answer: 1
  why: "`depends_on` chỉ đảm bảo container db được start trước, không đợi Postgres sẵn sàng nhận kết nối; cần healthcheck cho db và `condition: service_healthy`. `localhost` trong container là chính app, không phải db."
---

## Trả lời ngắn

**Docker Compose** mô tả **nhiều container chạy cùng nhau** (app, DB, cache) trong **một file YAML** và bật tắt cả cụm bằng `docker compose up` / `down`. Hợp cho **dev, test tích hợp và hệ nhỏ một máy**; cần nhiều máy, tự hồi phục, autoscale thì lên Kubernetes.

```mermaid
flowchart TD
  F["compose.yaml"] -->|"docker compose up"| N["Network riêng của project"]
  N --> A["app"]
  N --> D["db:5432"]
  A -->|"gọi bằng tên service"| D
  D --> V["Volume giữ dữ liệu"]
```

**3 ý phải nói:**

1. Một file YAML, một lệnh; Compose tạo **network riêng** để service **gọi nhau bằng tên** (`db:5432`).
2. **`depends_on`** chỉ là thứ tự khởi động; muốn đợi DB sẵn sàng thật thì cần **healthcheck** + `condition: service_healthy`.
3. Dùng cho **dev, test, hệ nhỏ một máy**; nhiều máy, tự hồi phục, autoscale thì **Kubernetes**.

## 1. File compose tối thiểu trông thế nào?

```yaml
services:
  app:
    build: .
    ports: ["8080:8080"]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/shop
      SPRING_DATA_REDIS_HOST: redis
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:18
    environment: { POSTGRES_DB: shop, POSTGRES_PASSWORD: dev }
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U postgres"], interval: 5s, retries: 10 }
  redis:
    image: redis:8
volumes:
  pgdata:
```

## 2. `depends_on` đảm bảo điều gì?

- Dạng ngắn chỉ đảm bảo **thứ tự start**, không đợi DB **sẵn sàng nhận kết nối**.
- Muốn đợi thật: `condition: service_healthy` kèm `healthcheck` ở service kia.
- Ứng dụng vẫn nên **tự retry kết nối** khi khởi động; production không có `depends_on`.

## 3. Lệnh hằng ngày?

```bash
docker compose up -d --build     # build lại và chạy nền
docker compose logs -f app       # theo dõi log một service
docker compose exec db psql -U postgres
docker compose down              # dừng, giữ volume
docker compose down -v           # dừng và xoá cả volume (mất dữ liệu)
```

## 4. Khi nào không dùng Compose?

- Chạy **nhiều máy**, cần tự thay container chết trên máy khác, autoscale, rolling update không downtime.
- Cần quản lý secret, RBAC, network policy nghiêm túc.
- Một máy, ít service, chấp nhận vài giây gián đoạn khi deploy: Compose vẫn là lựa chọn **đơn giản và hợp lý**.

## Câu hỏi nối tiếp

- **Bind mount khác named volume?** Bind mount gắn thư mục máy thật (sửa code thấy ngay); named volume do Docker quản lý, hợp dữ liệu DB.
- **Spring Boot dùng Compose sẵn có được không?** Module `spring-boot-docker-compose` tự chạy `compose.yaml` khi start app ở dev và tự cấu hình kết nối; test thì dùng **Testcontainers**.
- **Bẫy:** "Dòng `version: '3.8'` ở đầu file là bắt buộc." Compose hiện tại bỏ qua trường này và chỉ cảnh báo; lệnh là `docker compose` (v2), bản `docker-compose` v1 đã ngừng hỗ trợ.

::::deep[Vì sao dữ liệu PostgreSQL 18 "biến mất" sau khi tạo lại container]
Từ image `postgres:18`, thư mục dữ liệu mặc định đổi thành `/var/lib/postgresql/18/docker` và volume khai báo trong image là `/var/lib/postgresql`. File compose cũ vẫn mount vào `/var/lib/postgresql/data` thì dữ liệu thật được ghi vào một **volume ẩn danh**, `down` rồi `up` là mất. Mount vào `/var/lib/postgresql` như ví dụ trên, hoặc đặt `PGDATA` tường minh. Lên bản major (17 → 18) vẫn cần `pg_upgrade` hoặc dump/restore, không chỉ đổi tag.
::::
