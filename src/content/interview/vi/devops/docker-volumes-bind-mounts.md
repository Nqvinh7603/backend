---
status: hidden
title: "Docker volume là gì? Named volume, bind mount và tmpfs khác nhau thế nào?"
level: junior
access: pro
order: 380
subtopic: docker
tags: [docker, volume, storage]
posts: [docker-cho-spring-boot]
related: [docker-compose-when-to-use, docker-image-container-registry, docker-common-commands]
quiz:
  question: "Chạy Postgres bằng compose với named volume, rồi `docker compose down`. Lần `up` tiếp theo dữ liệu thế nào?"
  options:
    - "Mất hết, vì `down` xoá container cùng mọi volume gắn với nó"
    - "Vẫn còn: `down` giữ volume, chỉ `down -v` mới xoá"
    - "Chỉ còn nếu dùng bind mount, named volume thì bị xoá"
    - "Mất, vì dữ liệu named volume nằm trong layer ghi của container"
  answer: 1
  why: "Named volume nằm ngoài lifecycle của container, `docker compose down` không xoá nó; chỉ `down -v` mới xoá. Layer ghi của container mới là thứ mất khi xoá container."
  wrong:
    - "`down` chỉ xoá container và network. Volume chỉ bị xoá khi thêm cờ `-v`."
    - "Named volume cũng nằm ngoài container như bind mount, nên `down` không đụng tới cả hai."
    - "Named volume là vùng lưu riêng do Docker quản, tách khỏi layer ghi; chỉ file ngoài volume mới mất theo container."
---

## Trả lời ngắn

File ghi trong container nằm ở **lớp ghi tạm** và **mất khi xoá container**. Dữ liệu cần giữ đặt trong **volume**, sống ngoài container. Ba kiểu: **named volume**, **bind mount**, **tmpfs**.

```mermaid
flowchart TD
  Q["Dữ liệu là gì?"] -->|"DB, upload cần giữ"| V["Named volume"]
  Q -->|"code, config khi dev"| B["Bind mount thư mục host"]
  Q -->|"secret, file tạm"| T["tmpfs trong RAM"]
  Q -->|"không cần giữ"| L["Layer ghi, mất khi rm"]
```


**3 ý phải nói:**

1. Named volume cho dữ liệu DB.
2. Bind mount cho code, config khi dev.
3. `down` giữ volume, `down -v` xoá.

## 1. Ba kiểu khác nhau thế nào?

Giống phòng khách sạn và tủ gửi đồ: đồ để trong phòng (container) bị dọn khi trả phòng; đồ gửi tủ (volume) vẫn còn khi bạn quay lại.

| | Named volume | Bind mount | tmpfs |
|---|---|---|---|
| Nằm ở đâu | vùng Docker quản lý | thư mục bạn chỉ định trên host | RAM |
| Còn sau `docker rm` | có | có | không |
| Hợp với | dữ liệu DB, file upload | code, config khi dev | file tạm, secret |

```bash
docker run -d -v pgdata:/var/lib/postgresql postgres:18                         # named volume
# postgres 17 trở xuống mount /var/lib/postgresql/data; từ 18 là /var/lib/postgresql (mount sai chỗ là mất dữ liệu)
docker run -d --mount type=bind,src="$PWD"/config,dst=/app/config,readonly app   # bind mount
```

## 2. Gắn vào thư mục đã có file trong image thì sao?

- **Named volume rỗng**: Docker chép nội dung có sẵn trong image vào volume lần đầu.
- **Bind mount**: **che hết** nội dung trong image; thư mục host rỗng thì app thấy rỗng.

## 3. Dọn volume?

`docker volume ls` để xem, `docker volume rm pgdata` để xoá hẳn dữ liệu. Với compose, `docker compose down` giữ volume, chỉ `down -v` mới xoá.

## Câu hỏi nối tiếp

- **Backup volume PostgreSQL thế nào?** Dùng `pg_dump`; chép file thô khi DB đang chạy dễ ra bản hỏng.
- **Hai container dùng chung một volume?** Được, nhưng hai PostgreSQL chung một thư mục dữ liệu là hỏng.
- **Bind mount báo Permission denied?** UID chạy trong container khác chủ thư mục trên host; `chown` thư mục theo UID đó.
- **Bẫy:** "`docker compose down` làm mất dữ liệu DB." Chỉ `down -v` mới xoá; nhưng mount sai đường dẫn thì dữ liệu vẫn có thể mất.
