---
title: "Docker network là gì? Container gọi nhau bằng tên thế nào, và có những loại network nào?"
level: junior
access: free
order: 250
subtopic: docker
tags: [docker, network, dns]
posts: [docker-cho-spring-boot]
related: [docker-port-mapping-publish, docker-compose-when-to-use, container-vs-virtual-machine]
---

## Trả lời ngắn

Mỗi container có **network namespace riêng** (IP, bảng định tuyến, cổng riêng). **Docker network** là mạng ảo nối các container: container trong **cùng một network** gọi nhau trực tiếp, và nếu là **network do bạn tạo** (user-defined) thì gọi được **bằng tên** nhờ DNS nội bộ của Docker. Driver hay gặp: **bridge** (mặc định, một máy), **host** (dùng thẳng mạng của máy), **none** (không mạng), **overlay** (nhiều máy, Swarm).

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

## Tóm tắt

- Mỗi container một network namespace.
- Cùng network mới gọi trực tiếp được.
- Network tự tạo có DNS theo tên; bridge mặc định thì không.
- `localhost` trong container là chính nó.
- Kubernetes dùng CNI, không dùng Docker network.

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
