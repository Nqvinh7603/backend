---
status: hidden
title: "Dùng Docker Compose trên production: restart policy, healthcheck, giới hạn tài nguyên và ghim tag image thế nào?"
level: mid
access: pro
order: 420
subtopic: docker
tier: extended
tags: [docker-compose, docker, deployment, production]
posts: [docker-compose-production-mot-vps]
related: [docker-compose-when-to-use, docker-non-root-healthcheck, vps-docker-compose-blue-green-rollback]
quiz:
  question: "Compose production dùng `image: myapp:latest`. Bản mới lỗi, cần quay về bản trước. Vấn đề là gì?"
  options:
    - "Không sao: `docker compose down` rồi `up` là tự về bản trước"
    - "Compose tự giữ lịch sử image, chạy `docker compose rollback`"
    - "`latest` đã trỏ sang bản lỗi, không biết bản trước là tag nào"
    - "Chỉ cần xoá cache Docker là image cũ được kéo lại"
  answer: 2
  why: "`latest` là nhãn di động: bản mới ghi đè nó. Ghim tag theo version hoặc git SHA thì rollback chỉ là đổi tag và `up -d`. Compose không có lệnh rollback."
  wrong:
    - "`up` lại vẫn chạy `myapp:latest`, mà `latest` giờ là bản lỗi."
    - "Compose không có lệnh `rollback` và không ghi lại bản nào đã chạy trước đó."
    - "Kéo lại `latest` thì vẫn ra bản lỗi; xoá image local còn có thể mất luôn bản cũ duy nhất."
---

## Trả lời ngắn

File Compose cho dev chưa đủ cho production. Cần thêm: **tự khởi động lại**, **healthcheck**, **trần RAM/CPU**, **trần log**, và **ghim tag image** để quay về được.

```mermaid
flowchart TD
  P["Tag cố định: app:1.4.2"] --> U["docker compose up -d"]
  U --> H["healthcheck: healthy?"]
  H -->|"chết"| R["restart: unless-stopped"]
  H --> L["mem_limit, log max-size"]
```

**3 ý phải nói:**

1. Không dùng `latest` trên production.
2. Healthcheck chỉ gắn nhãn, không tự restart.
3. `up -d` thay container gây gián đoạn ngắn.

## 1. Khác file dev ở đâu?

Giống xe đi đường dài: vẫn chiếc xe đó, nhưng phải có lốp dự phòng và đồng hồ xăng.

- **`restart: unless-stopped`**: container chết hay máy reboot thì tự chạy lại.
- **`healthcheck`** + `depends_on: condition: service_healthy`: app chờ DB nhận kết nối thật.
- **`mem_limit: 1g`, `cpus: 1.0`**: một service rò bộ nhớ không kéo sập cả máy.
- **`logging`** với `max-size: 10m`, `max-file: 3`.
- **`ports: ["127.0.0.1:8080:8080"]`**: chỉ Nginx thấy app.

## 2. Ghim tag image thế nào?

| Cách | Rollback |
| --- | --- |
| `app:latest` | không biết bản trước là gì |
| `app:1.4.2` hoặc `app:<git-sha>` | đổi tag, `up -d` |
| thêm `@sha256:...` | chắc chắn từng byte |

CI ghi tag vào `.env` (`APP_TAG=1.4.2`), file Compose dùng `image: app:${APP_TAG}`.

## 3. Deploy có rớt request không?

Có. `docker compose pull && docker compose up -d` **dừng container cũ rồi mới chạy cái mới**: mất vài giây đến vài chục giây với app Java. Cần không gián đoạn thì chạy hai bản blue-green sau Nginx.

## Câu hỏi nối tiếp

- **Secret để đâu?** File `.env` quyền 600, không vào Git; hoặc `secrets:` của Compose.
- **Kiểm file trước khi chạy?** `docker compose config` in ra cấu hình cuối, báo lỗi cú pháp.
- **Bẫy:** tưởng healthcheck sẽ cứu container treo. Docker chỉ gắn nhãn `unhealthy`; `restart:` chỉ chạy khi process thoát. Cần cảnh báo, hoặc một tiến trình giám sát restart hộ.
