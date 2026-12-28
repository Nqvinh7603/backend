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

Container cùng network gọi thẳng được nhau. Trên network tự tạo thì gọi bằng tên, nhờ DNS nội bộ của Docker. Driver thường dùng là bridge.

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

## 1. `UnknownHostException: db` trên bridge mặc định

App Spring Boot báo lỗi này khi hai container chạy bằng `docker run` mà không có `--network`. Chúng nằm chung bridge mặc định, nơi chỉ gọi nhau được bằng IP, và IP có thể đổi khi container chạy lại. Tạo một network rồi gắn cả hai vào:

```bash
docker network create shop
docker run -d --name db --network shop -e POSTGRES_PASSWORD=dev postgres:19
docker run -d --name order --network shop \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/postgres shop/order:1.4.0
```

Giờ `db` được DNS của Docker đổi ra IP. Container không gắn vào `shop` thì không gọi được hai container này, nên network riêng cũng cô lập tốt hơn. Docker Compose tự tạo network như vậy, vì thế trong Compose gọi tên service là được.

## 2. Chọn driver bridge, host, none hay overlay

Ứng dụng web trên một máy thì dùng bridge, mở port ra ngoài bằng `-p`. Các driver còn lại cho nhu cầu riêng:

- `host`: dùng thẳng mạng của máy, không cần `-p`, dễ đụng port.
- `none`: không có mạng ngoài, hợp với job chỉ xử lý file.
- `overlay`: nối container trên nhiều máy trong Docker Swarm. Kubernetes dùng plugin mạng riêng (CNI).

## 3. `localhost` trong container là chính container đó

App gọi `localhost:5432` thì tìm Postgres ngay trong container của app và nhận `Connection refused`. Muốn gọi dịch vụ chạy trên máy host, dùng `host.docker.internal`. Docker Desktop có sẵn tên này, còn trên Linux phải thêm `--add-host=host.docker.internal:host-gateway`.

## Câu hỏi nối tiếp

- **Hai container ở hai network khác nhau gọi nhau được không?** Không, trừ khi gắn một bên vào cả hai network.
- **DNS đúng mà vẫn không kết nối được?** App đích có thể chỉ nghe `127.0.0.1` thay vì `0.0.0.0`.
- **Bẫy:** Thêm `-p 5432:5432` để app gọi được DB. Trong cùng network không cần, mà port DB lại mở ra ngoài máy.
