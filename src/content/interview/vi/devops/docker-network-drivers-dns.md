---
status: hidden
title: "Docker network là gì? Container gọi nhau bằng tên thế nào, và có những loại network nào?"
level: junior
access: pro
order: 360
subtopic: docker
tier: extended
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
  wrong:
    - "`localhost` trong container `app` là chính `app`, không phải host hay `db`."
    - "`EXPOSE` chỉ là ghi chú về port trong image, không tạo DNS và cũng không mở port."
    - "Network `none` cắt hết mạng của container, nên `app` càng không nối được tới `db`."
---

## Trả lời ngắn

Container **cùng một network** gọi nhau trực tiếp; trên **network tự tạo** thì gọi được **bằng tên** nhờ DNS nội bộ. Driver hay gặp: **bridge** (một máy), **host**, **none**, **overlay** (nhiều máy).

```mermaid
flowchart TD
  N["docker network create shop"] --> A["Container app"]
  N --> D["Container db"]
  A -->|"db:5432"| S["DNS nội bộ 127.0.0.11"]
  S -->|"trả IP của db"| D
  A -->|"localhost"| A2["Chính container app"]
```



**3 ý phải nói:**

1. Bridge mặc định không gọi bằng tên.
2. `localhost` là chính container.
3. Cùng network không cần `-p`.

## 1. Vì sao gọi `db:5432` lúc được lúc không?

Giống tổng đài nội bộ công ty: chỉ phòng ban có danh bạ (network tự tạo) mới gọi nhau bằng tên; mạng chung không có danh bạ thì phải nhớ số (IP).

| | Bridge mặc định | Bridge tự tạo |
|---|---|---|
| Gọi bằng tên | không, chỉ bằng IP | có |
| Cô lập | mọi container chung một mạng | chỉ container được gắn vào |

```bash
docker network create shop
docker run -d --name db --network shop -e POSTGRES_PASSWORD=dev postgres:18
docker run -d --name order --network shop \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/postgres shop/order:1.4.0
```

Docker Compose tự tạo network riêng, nên trong compose gọi bằng tên service là chạy.

## 2. Các driver khác nhau thế nào?

- **bridge**: mạng riêng trên một máy; cần `-p` để bên ngoài gọi vào.
- **host**: dùng chung mạng của máy, không cần `-p`.
- **none**: không có mạng.
- **overlay**: nối container trên nhiều máy. Kubernetes thì dùng plugin mạng riêng (CNI).

## 3. Trong container gọi `localhost` thì tới đâu?

**Chính container đó**, không phải máy host. Muốn gọi dịch vụ trên máy host thì dùng `host.docker.internal`: có sẵn trên Docker Desktop, còn Linux phải thêm `--add-host=host.docker.internal:host-gateway`.

## Câu hỏi nối tiếp

- **Hai container ở hai network khác nhau nói chuyện được không?** Không, trừ khi gắn một bên vào cả hai network.
- **DNS đúng mà vẫn không vào được?** App trong container có thể chỉ nghe `127.0.0.1` thay vì `0.0.0.0`.
- **Bẫy:** "Muốn container gọi nhau thì phải `-p`." `-p` chỉ để bên ngoài máy gọi vào.
