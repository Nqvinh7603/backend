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

**Docker Compose** mô tả **nhiều container chạy cùng nhau** (app, DB, cache) trong **một file YAML**, bật tắt cả cụm bằng một lệnh. Hợp cho **dev, test, hệ nhỏ một máy**; nhiều máy thì dùng Kubernetes.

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

## 1. File compose tối thiểu?

Giống tờ thực đơn cho cả bữa: liệt kê món nào, món nào nấu trước, rồi một lệnh là bếp làm hết.

```yaml
services:
  app:
    build: .
    ports: ["8080:8080"]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/shop
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:18
    environment: { POSTGRES_DB: shop, POSTGRES_PASSWORD: dev }
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U postgres"], interval: 5s, retries: 10 }
volumes:
  pgdata:
```

Compose tạo một network riêng nên `app` gọi được `db:5432`.

## 2. `depends_on` đảm bảo điều gì?

- Dạng ngắn chỉ đảm bảo container `db` **được start trước**, không đợi Postgres **sẵn sàng nhận kết nối**.
- Muốn đợi thật: thêm `healthcheck` cho `db` và `condition: service_healthy`.
- App vẫn nên tự thử kết nối lại khi khởi động.

## 3. Khi nào không dùng Compose?

Khi cần chạy **nhiều máy**, tự thay container chết, tự co giãn, deploy không gián đoạn. Một máy, ít service thì Compose vẫn **đơn giản và hợp lý**.

## Câu hỏi nối tiếp

- **`down` khác `down -v`?** `down` giữ volume; `down -v` xoá cả volume, mất dữ liệu.
- **Spring Boot có dùng sẵn Compose không?** Module `spring-boot-docker-compose` tự chạy `compose.yaml` khi start app ở dev.
- **Bẫy:** "Trong container gọi `localhost:5432` là tới DB." `localhost` là chính container app; phải gọi `db:5432`.
