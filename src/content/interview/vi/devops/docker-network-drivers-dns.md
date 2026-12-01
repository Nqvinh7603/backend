---
title: "Docker network là gì? Container gọi nhau bằng tên thế nào, và có những loại network nào?"
level: junior
access: free
order: 250
subtopic: docker
tags: [docker, network, dns]
posts: [docker-cho-spring-boot]
related: [docker-port-mapping-publish, docker-compose-when-to-use, container-vs-virtual-machine]
quiz:
  question: "Container `app` và `db` chạy trên bridge mặc định của Docker. `app` gọi `db:5432` thì không resolve được tên. Sửa thế nào?"
  options:
    - "Tạo network riêng cho cả hai; network tự tạo có DNS theo tên"
    - "Publish `-p 5432:5432` cho db rồi gọi `localhost:5432` từ app"
    - "Thêm `EXPOSE 5432` vào Dockerfile của db để đăng ký tên"
    - "Chuyển db sang network `none` để chỉ nhận kết nối nội bộ"
  answer: 0
  why: "Bridge mặc định chỉ cho gọi nhau bằng IP; network tự tạo có DNS nội bộ resolve tên container. `localhost` trong container app là chính app, không phải host hay db."
---

## Trả lời ngắn

Mỗi container có **network namespace riêng**; container trong **cùng một network** gọi nhau trực tiếp, và trên **network tự tạo** thì gọi được **bằng tên** nhờ DNS nội bộ của Docker. Driver hay gặp: **bridge** (một máy), **host**, **none**, **overlay** (nhiều máy).

```mermaid
flowchart TD
  N["docker network create shop"] --> A["Container app"]
  N --> D["Container db"]
  A -->|"db:5432"| S["DNS nội bộ 127.0.0.11"]
  S -->|"trả IP của db"| D
  A -->|"localhost"| A2["Chính container app"]
```

**3 ý phải nói:**

1. **Bridge mặc định** chỉ gọi nhau bằng IP; **bridge tự tạo** có **DNS theo tên** và cô lập theo network.
2. **`localhost` trong container là chính nó**, không phải máy host; container cùng network gọi nhau qua **cổng gốc**, không cần `-p`.
3. **host** dùng thẳng mạng máy, **none** không mạng, **overlay** nối nhiều máy; Kubernetes dùng **CNI**, không dùng Docker network.

## 1. Vì sao container gọi `db:5432` lúc được lúc không?

| | Bridge mặc định (`bridge`) | Bridge tự tạo |
|---|---|---|
| Gọi nhau bằng tên | **Không**, chỉ bằng IP | **Có**, DNS nội bộ `127.0.0.11` |
| Cô lập | Mọi container không chỉ định network đều vào chung | Chỉ container được gắn vào |
| Gắn, gỡ lúc đang chạy | Phải tạo lại container | `docker network connect/disconnect` |

```bash
docker network create shop
docker run -d --name db --network shop -e POSTGRES_PASSWORD=dev postgres:18
docker run -d --name order --network shop \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/postgres shop/order:1.4.0
```

Docker Compose tự tạo network riêng cho mỗi project, nên trong compose gọi bằng tên service là chạy.

## 2. Các driver khác nhau thế nào?

- **bridge**: mạng riêng trên một host, ra ngoài qua NAT; cần `-p` để bên ngoài gọi vào.
- **host**: container dùng chung mạng của host, không có cô lập cổng, không cần `-p`; hiệu năng mạng cao nhất. Hành vi đầy đủ chỉ trên Linux.
- **none**: chỉ có loopback, cho job xử lý dữ liệu không được ra mạng.
- **overlay**: nối container trên nhiều host (Docker Swarm). Trên Kubernetes thì mạng do CNI plugin lo, không dùng network của Docker.
- **macvlan / ipvlan**: container có IP thật trong mạng LAN, cho hệ thống cũ cần thấy từng máy.

## 3. Trong container gọi `localhost` thì tới đâu?

**Chính container đó**, không phải máy host. Muốn gọi dịch vụ trên host:

- Docker Desktop: `host.docker.internal`.
- Linux: thêm `--add-host=host.docker.internal:host-gateway`.

## Câu hỏi nối tiếp

- **Hai container ở hai network khác nhau nói chuyện được không?** Không, trừ khi gắn một trong hai vào cả hai network; đây là cách tách tầng frontend và database.
- **Tên container không phân giải được dù cùng network?** Kiểm tên thật bằng `docker ps`; DNS chỉ phân giải tên bạn đặt và alias, không phân giải tên ngẫu nhiên Docker tự sinh.
- **Bẫy:** "Muốn container gọi nhau thì phải `-p` cổng ra host." `-p` chỉ để bên ngoài host gọi vào; container cùng network gọi nhau qua cổng gốc.

::::deep[Gỡ lỗi mạng giữa hai container]
```bash
docker network inspect shop            # ai đang gắn vào, IP bao nhiêu
docker exec -it order getent hosts db  # tên db phân giải ra IP nào
docker run --rm -it --network shop nicolaka/netshoot \
  sh -c "nc -zv db 5432; dig db"       # thử cổng và DNS từ cùng network
```

Lỗi hay gặp: app trong container `db` chỉ lắng nghe `127.0.0.1` thay vì `0.0.0.0`, nên container khác không vào được dù DNS đúng. Kiểm bằng `ss -ltn` bên trong container.
::::
