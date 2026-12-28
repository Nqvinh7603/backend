---
status: hidden
title: "Docker Compose dùng để làm gì, viết file compose cho Spring Boot + PostgreSQL + Redis thế nào?"
level: junior
access: pro
order: 390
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
  wrong:
    - "`depends_on` không phụ thuộc network. Mặc định mọi service trong một file compose đã chung một network."
    - "Compose có theo `depends_on`: container `db` được start trước `app`. Nó chỉ không đợi Postgres sẵn sàng."
    - "`localhost` trong container là chính container `app`. Phải gọi DB bằng tên service `db`."
---

## Trả lời ngắn

Docker Compose khai báo app, DB và cache trong một file YAML rồi bật cả cụm bằng `docker compose up`. Hợp cho máy dev, test và hệ nhỏ chạy một máy. Cần nhiều máy thì dùng Kubernetes.

```mermaid
flowchart TD
  F["compose.yaml"] -->|"docker compose up"| N["Network riêng của project"]
  N --> A["app"]
  N --> D["db:5432"]
  A -->|"gọi bằng tên service"| D
  D --> V["Volume giữ dữ liệu"]
```

**3 ý phải nói:**

1. Service gọi nhau bằng tên.
2. `depends_on` chỉ là thứ tự start.
3. Nhiều máy thì Kubernetes.

## 1. File compose cho Spring Boot, PostgreSQL và Redis

Không có Compose, người mới vào dự án phải tự cài đúng bản Postgres, Redis rồi hỏi mật khẩu dev. Để file này ở gốc repo thì họ chỉ cần `docker compose up`:

```yaml
services:
  app:
    build: .
    ports: ["8080:8080"]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/shop
      SPRING_DATASOURCE_USERNAME: postgres
      SPRING_DATASOURCE_PASSWORD: dev
      SPRING_DATA_REDIS_HOST: redis
    depends_on:
      db: { condition: service_healthy }
      redis: { condition: service_started }
  db:
    image: postgres:19
    environment: { POSTGRES_DB: shop, POSTGRES_PASSWORD: dev }
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U postgres"], interval: 5s, retries: 10 }
  redis:
    image: redis:8
volumes:
  pgdata:
```

Compose tạo một network riêng cho cụm này, nên `app` gọi được `db:5432` và `redis:6379` bằng tên service.

## 2. Chờ Postgres sẵn sàng bằng healthcheck

Viết gọn `depends_on: [db]` thì Compose start container `db` trước, rồi start `app` luôn. Postgres còn đang khởi tạo, app kết nối và nhận `Connection refused`.

Vì vậy file trên có `healthcheck` cho `db` và `condition: service_healthy`: `app` đợi tới khi `pg_isready` báo được. App vẫn nên tự thử kết nối lại, vì DB có thể restart lúc đang chạy.

## 3. Khi nào chuyển từ Compose sang Kubernetes

Compose chỉ lo cho một máy. Máy đó chết thì cả cụm chết, và nó cũng không tự co giãn hay deploy cuốn chiếu. Cần những thứ này thì chuyển sang Kubernetes. Vài service trên một VPS thì cứ dùng Compose cho dễ vận hành.

## Câu hỏi nối tiếp

- **`down` khác `down -v`?** `down` giữ volume; `down -v` xoá cả volume, mất dữ liệu.
- **Spring Boot có dùng sẵn Compose không?** Module `spring-boot-docker-compose` tự chạy `compose.yaml` khi start app ở dev.
- **Bẫy:** Mang nguyên `localhost:5432` từ máy dev vào container thì app tự gọi chính nó và bị từ chối. Trong Compose phải là `db:5432`.
