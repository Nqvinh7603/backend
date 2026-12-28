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

Xoá container là mất file ghi trong đó, nên dữ liệu cần giữ phải nằm ngoài. Named volume do Docker quản lý, bind mount là một thư mục của host, tmpfs nằm trong RAM.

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

## 1. `docker rm` một container Postgres

Không gắn volume có tên thì bảng và dữ liệu đi theo đúng container đó. Xoá nó, chạy container mới là gặp một database trống. Dòng đầu dưới đây đưa dữ liệu ra named volume `pgdata`, container sau gắn lại là thấy đủ.

```bash
docker run -d -v pgdata:/var/lib/postgresql postgres:18                         # named volume
# postgres 17 trở xuống mount /var/lib/postgresql/data; từ 18 là /var/lib/postgresql (mount sai chỗ là mất dữ liệu)
docker run -d --mount type=bind,src="$PWD"/config,dst=/app/config,readonly app   # bind mount
```

Dòng cuối là bind mount: sửa file trong `config` trên máy, container thấy ngay. Nó dính vào đường dẫn và quyền file của từng máy, nên dữ liệu DB cứ để named volume. Còn tmpfs dành cho file tạm hay secret, container dừng là hết.

## 2. Mount xong thì file trong image biến mất

Image có sẵn `/app/config/application.yml`, bạn bind mount một thư mục host rỗng vào `/app/config`, app báo không thấy file. Bind mount che toàn bộ nội dung cũ của thư mục đích.

Named volume thì khác: volume đang rỗng thì lần gắn đầu Docker chép file từ image sang.

## 3. Dọn volume mà không mất database

`docker volume ls` liệt kê, `docker volume rm pgdata` xoá hẳn. Với Compose, `docker compose down` giữ named volume, lần `up` sau dữ liệu vẫn còn. Thêm `-v` mới xoá.

## Câu hỏi nối tiếp

- **Backup volume PostgreSQL thế nào?** Dùng `pg_dump`; chép file thô khi DB đang chạy dễ ra bản hỏng.
- **Hai container dùng chung một volume?** Được, nhưng hai PostgreSQL chung một thư mục dữ liệu là hỏng.
- **Bind mount báo Permission denied?** UID chạy trong container khác chủ thư mục trên host; `chown` thư mục theo UID đó.
- **Bẫy:** Có khai volume chưa chắc đã an toàn. Gắn sai đường dẫn thì Postgres ghi ra chỗ khác, và xoá container xong mới biết mất dữ liệu.
