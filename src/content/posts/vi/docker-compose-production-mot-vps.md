---
status: hidden
title: "Docker Compose cho production trên một VPS"
description: "Đưa file compose từ máy dev lên production trên một VPS: restart policy, healthcheck với depends_on, giới hạn RAM và CPU, ghim tag image, giới hạn log, secret ngoài Git, port chỉ mở cho Nginx, và vì sao `docker compose up -d` vẫn có vài giây gián đoạn."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker-compose, docker, deployment, linux]
---

:::summary
```mermaid
flowchart TD
  U["Người dùng"] --> N["Nginx hoặc Caddy :443"]
  N -->|"127.0.0.1:8080"| A["app: tag SHA, mem 1g"]
  A -->|"đợi healthy"| D["db: volume, không mở port"]
  A --> L["log: max-size 10m"]
```

- **`restart: unless-stopped`**: container tự chạy lại khi lỗi và khi server khởi động lại.
- **`healthcheck` + `depends_on: condition: service_healthy`**: app chỉ start khi DB thật sự nhận kết nối.
- **Giới hạn tài nguyên** (`mem_limit` hoặc `deploy.resources.limits`) để một container không ăn hết RAM của cả máy.
- **Ghim tag image** theo commit SHA, không dùng `latest`; **giới hạn log** bằng `max-size`.
- Port app bind **`127.0.0.1`**, chỉ Nginx/Caddy mở ra ngoài; `up -d` tạo lại container nên có **vài giây gián đoạn**.

**Đọc tiếp nếu:** bạn đang chạy production bằng đúng file compose dùng ở máy dev.
:::

## 1. Vấn đề

VPS 4 GB RAM chạy app, Postgres và Redis bằng Compose. Một đêm app rò bộ nhớ, ăn 3,8 GB, kernel giết Postgres. Sáng ra đĩa còn 0% vì log JSON của Docker đã lên 18 GB.

## 2. Ý chính

File compose cho dev giống bản vẽ phòng thí nghiệm; production cần thêm cầu dao, bình cứu hoả và khoá cửa. Năm thứ phải thêm:

| Vấn đề | Thêm gì | Không có thì |
| --- | --- | --- |
| container chết, server reboot | `restart: unless-stopped` | app tắt tới khi có người SSH vào |
| app start trước DB sẵn sàng | `healthcheck` + `condition: service_healthy` | app lỗi kết nối lúc khởi động |
| một container ăn hết RAM | `mem_limit` / `deploy.resources.limits` | kernel OOM giết nhầm DB |
| không biết đang chạy bản nào | tag image bằng commit SHA | `latest` đổi âm thầm, rollback mù |
| log đầy đĩa | `logging` `max-size`, `max-file` | đĩa 100%, DB ngừng ghi |

### 2.1 Secret và port để đâu?

- Secret để trong file `.env` trên server (`chmod 600`), **không commit** lên Git; Compose tự đọc `.env` cạnh file compose.
- Port app ghi `127.0.0.1:8080:8080`: chỉ Nginx trên cùng máy gọi được. Ghi `8080:8080` là mở ra mọi địa chỉ, và Docker tự thêm luật iptables nên **đi vòng qua ufw**.
- DB không cần `ports:`; app gọi `db:5432` qua network của Compose.

### 2.2 Compose có hợp không?

| Dùng khi | Không dùng khi |
| --- | --- |
| một máy, vài service, team nhỏ | cần nhiều máy, tự thay máy chết |
| chấp nhận vài giây gián đoạn khi deploy, hoặc làm blue-green | cần tự co giãn theo tải |
| muốn dev và production gần giống nhau | đã có ECS hay Kubernetes |

### 2.3 Chạy thật hay vấp ở đâu?

- **App treo mà không tự restart**: `restart:` chỉ phản ứng khi process thoát. Container bị đánh dấu `unhealthy` vẫn chạy tiếp; Compose không restart theo healthcheck. Cho app tự thoát khi lỗi nặng (`-XX:+ExitOnOutOfMemoryError`) và cảnh báo bằng uptime check từ ngoài.
- **App restart vài phút một lần với exit 137**: `mem_limit: 1g` nhưng heap tính theo RAM cả máy. Đặt `-XX:MaxRAMPercentage=75` để JVM tự tính theo giới hạn của container.
- **Reboot xong không có gì chạy lại**: restart policy cần Docker daemon tự khởi động cùng máy (`systemctl enable docker`).

## 3. File compose cho production

```yaml
services:
  app:
    image: registry.gitlab.com/acme/shop:${APP_TAG}   # APP_TAG=3f9c2ab, không phải latest
    restart: unless-stopped
    env_file: .env                                    # không commit
    ports: ["127.0.0.1:8080:8080"]                    # chỉ Nginx trên máy gọi được
    mem_limit: 1g
    depends_on:
      db: { condition: service_healthy }
    logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }
  db:
    image: postgres:18.1
    restart: unless-stopped
    environment: { POSTGRES_USER: shop, POSTGRES_PASSWORD: "${DB_PASSWORD}" }   # DB_PASSWORD in .env
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U shop"], interval: 5s, retries: 10 }
volumes:
  pgdata:
# ghi APP_TAG=3f9c2ab vào .env, rồi: docker compose pull app && docker compose up -d   -> chỉ tạo lại app
```

`docker compose config` in ra file đã gộp biến, kiểm trước khi chạy. Nền tảng khác: Podman có `podman compose`; nhiều máy thì ECS hoặc Kubernetes.

## 4. Làm việc với AI

**Giao cho AI:** chuyển file compose dev sang production, thêm healthcheck và giới hạn log.

**Tự kiểm:**

- [ ] Không còn tag `latest` hay image không có tag.
- [ ] Mọi service có `restart`; DB có `healthcheck`, app có `condition: service_healthy`.
- [ ] Không có `ports:` nào thiếu `127.0.0.1` ngoài Nginx/Caddy.
- [ ] `.env` có trong `.gitignore`; `docker compose config` chạy không lỗi.
- [ ] Có giới hạn log và giới hạn RAM; tổng RAM đặt ra nhỏ hơn RAM máy.

## 5. Bài tập

### Bài 1: Đọc sự cố

Sau mỗi lần deploy bằng `docker compose pull && docker compose up -d`, người dùng thấy lỗi 502 khoảng 20 giây. AI đề xuất: "thêm `restart: always` cho app". Có đúng không?

::::deep[Lời giải Bài 1]
- Không. `up -d` **dừng container cũ rồi mới tạo container mới**; 20 giây là lúc Spring Boot khởi động, Nginx không có ai để gọi nên trả 502. `restart` không liên quan.
- Giảm: start nhanh hơn, Nginx thử lại (`proxy_next_upstream`) chỉ che được vài giây.
- Bỏ hẳn: **blue-green**, chạy bản mới ở port khác, đợi healthy, đổi upstream Nginx rồi mới dừng bản cũ.
::::

## Tóm tắt

- `restart: unless-stopped` cho mọi service.
- `healthcheck` + `condition: service_healthy` thay cho `depends_on` trơn.
- Giới hạn RAM và log; ghim tag theo SHA.
- Bind `127.0.0.1`, secret trong `.env` ngoài Git.
- `up -d` có gián đoạn; cần 0 giây thì blue-green.

Đọc thêm: [Deploy Spring Boot lên VPS Linux: systemd, Nginx HTTPS và blue-green rollback](/posts/deploy-spring-boot-vps-systemd-nginx).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| restart policy | /ˈriː.stɑːrt ˈpɑː.lə.si/ | quy tắc tự chạy lại | "Every service has restart unless-stopped." |
| health check | /helθ tʃek/ | lệnh kiểm còn sống | "The app waits until the database health check passes." |
| memory limit | /ˈmem.ɚ.i ˈlɪm.ɪt/ | giới hạn RAM | "A memory limit stops one container from starving the host." |
| pin a tag | /pɪn ə tæɡ/ | ghim phiên bản image | "We pin images to the commit SHA, never latest." |
| log rotation | /lɑːɡ roʊˈteɪ.ʃən/ | xoay vòng, giới hạn log | "Docker log rotation keeps three files of ten megabytes." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
