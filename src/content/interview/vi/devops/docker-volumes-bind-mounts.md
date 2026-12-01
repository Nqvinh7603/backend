---
title: "Docker volume là gì? Named volume, bind mount và tmpfs khác nhau thế nào?"
level: junior
access: free
order: 270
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
  why: "Named volume nằm ngoài vòng đời container, `docker compose down` không xoá nó; chỉ `down -v` mới xoá. Layer ghi của container mới là thứ mất khi xoá container."
---

## Trả lời ngắn

File ghi trong container nằm ở **layer ghi tạm** và **mất khi xoá container**; dữ liệu cần giữ đặt trong **volume**, nằm ngoài vòng đời container. Ba kiểu: **named volume**, **bind mount**, **tmpfs**.

```mermaid
flowchart TD
  Q["Dữ liệu là gì?"] -->|"DB, upload cần giữ"| V["Named volume"]
  Q -->|"code, config khi dev"| B["Bind mount thư mục host"]
  Q -->|"secret, file tạm"| T["tmpfs trong RAM"]
  Q -->|"không cần giữ"| L["Layer ghi, mất khi rm"]
```

**3 ý phải nói:**

1. **Named volume** (Docker quản lý) cho dữ liệu DB, **bind mount** cho code/config khi dev, **tmpfs** cho file tạm nhạy cảm.
2. Named volume **rỗng** được copy nội dung image vào; **bind mount che** nội dung có sẵn ở đường dẫn đó.
3. `docker compose down` giữ volume, chỉ **`down -v`** mới xoá; dùng `--mount` để mount sai thì **báo lỗi rõ ràng**.

## 1. Ba kiểu khác nhau thế nào?

| | Named volume | Bind mount | tmpfs |
|---|---|---|---|
| Nằm ở đâu | Vùng Docker quản lý (`/var/lib/docker/volumes`) | Đường dẫn bạn chỉ định trên host | RAM |
| Sống sau `docker rm` | Có | Có (là thư mục host) | Không |
| Hợp với | Dữ liệu DB, upload | Code, config khi dev | Secret, file tạm |
| Quyền file | Docker lo | Theo UID trên host, hay lệch | |

```bash
docker volume create pgdata
docker run -d -v pgdata:/var/lib/postgresql postgres:18          # named volume
docker run -d --mount type=bind,src="$PWD"/config,dst=/app/config,readonly app   # bind
docker run -d --tmpfs /tmp app                                    # tmpfs
```

`--mount` dài hơn `-v` nhưng rõ ràng, và **báo lỗi** nếu thư mục nguồn không tồn tại; `-v` với bind thì **tự tạo thư mục rỗng**, dễ chạy nhầm.

## 2. Gắn volume vào thư mục đã có file trong image thì sao?

- **Named volume rỗng**: Docker **copy nội dung có sẵn** trong image vào volume lần đầu.
- **Bind mount**: **che hết** nội dung trong image bằng thư mục host; thư mục host rỗng thì app thấy thư mục rỗng.
- Đây là lý do bind mount đè lên `/app` có thể làm app "mất" file jar.

## 3. Quản lý và dọn volume?

```bash
docker volume ls
docker volume inspect pgdata      # Mountpoint trên host
docker volume rm pgdata           # xoá hẳn dữ liệu
docker volume prune               # chỉ volume ẩn danh không dùng; thêm -a cho cả volume có tên
```

## Câu hỏi nối tiếp

- **Backup volume của PostgreSQL thế nào?** Dùng `pg_dump` hoặc `pg_basebackup`; copy file thô khi DB đang chạy dễ cho bản sao hỏng.
- **Nhiều container dùng chung một volume được không?** Được, nhưng hai process cùng ghi một file thì phải tự lo khoá; hai PostgreSQL chung một thư mục dữ liệu là hỏng.
- **Bẫy:** "`docker compose down` làm mất dữ liệu DB." Chỉ `down -v` mới xoá volume; nhưng mount sai đường dẫn thì dữ liệu nằm trong volume ẩn danh và vẫn có thể mất.

::::deep[Image postgres:18 đổi đường dẫn dữ liệu]
Từ `postgres:18`, thư mục dữ liệu mặc định là `/var/lib/postgresql/18/docker` và volume khai báo trong image là `/var/lib/postgresql`. Compose cũ mount vào `/var/lib/postgresql/data` thì dữ liệu thật ghi vào một **volume ẩn danh**; `down` rồi `up` lại là thấy DB trống. Mount vào `/var/lib/postgresql` hoặc đặt `PGDATA` tường minh.

Bind mount trên Docker Desktop (macOS, Windows) đi qua lớp chia sẻ file giữa máy thật và VM nên chậm hơn hẳn named volume; thư mục build lớn (`node_modules`, `target`) nên để trong named volume.
::::
