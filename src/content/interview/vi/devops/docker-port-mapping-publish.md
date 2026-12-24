---
status: hidden
title: "Port mapping trong Docker là gì? -p, EXPOSE và -P khác nhau thế nào?"
level: junior
access: pro
order: 370
subtopic: docker
tags: [docker, network, port]
posts: [docker-cho-spring-boot]
related: [docker-network-drivers-dns, dockerfile-basics-instructions, nginx-in-front-of-spring-boot]
quiz:
  question: "Chạy `docker run -p 8080:80 web`, container đang chạy, nhưng từ máy khác gọi `host:8080` không được. Nguyên nhân hay gặp nhất?"
  options:
    - "Thứ tự sai: phải viết `-p 80:8080` theo dạng container:host"
    - "Thiếu `EXPOSE 80` trong Dockerfile nên cổng chưa được mở"
    - "Phải thêm `-P`, vì `-p` chỉ hoạt động khi đi cùng `-P`"
    - "App trong container nghe `127.0.0.1` thay vì `0.0.0.0`"
  answer: 3
  why: "Thứ tự `-p` luôn là host:container, và `EXPOSE` chỉ là ghi chú. Traffic được publish đi vào qua interface mạng của container, nên app chỉ nghe `127.0.0.1` sẽ không nhận được."
  wrong:
    - "`-p` luôn theo dạng `host:container`, nên `8080:80` đã đúng."
    - "`EXPOSE` chỉ là ghi chú; `-p` vẫn publish được cổng dù Dockerfile không có `EXPOSE`."
    - "`-p` chạy độc lập. `-P` là cờ khác: publish mọi cổng đã `EXPOSE` ra cổng ngẫu nhiên trên host."
---

## Trả lời ngắn

`-p 8080:80` chuyển traffic tới **cổng 8080 của máy host** vào **cổng 80 của container**; thứ tự luôn là **`host:container`**. `EXPOSE` trong Dockerfile **chỉ là ghi chú**, không mở gì.

```mermaid
flowchart TD
  U["Client ngoài máy"] -->|"host-ip:8080"| H["Host, cổng 8080"]
  H -->|"-p 8080:80"| C["Container, cổng 80"]
  C --> A["App phải nghe 0.0.0.0"]
  O["Container cùng network"] -->|"gọi thẳng cổng 80"| C
```


**3 ý phải nói:**

1. Thứ tự luôn là `host:container`.
2. App phải nghe `0.0.0.0`.
3. Đừng mở cổng DB ra mọi IP.

## 1. Các cách viết `-p`?

Giống số máy lẻ của khách sạn: gọi số tổng đài 8080 (host) thì được nối vào phòng 80 (container).

```bash
docker run -p 8080:8080 app             # mọi IP của host → container 8080
docker run -p 127.0.0.1:8080:8080 app   # chỉ chính máy host gọi được
docker run -p 9000:8080 app             # host 9000 → container 8080
```

## 2. Publish rồi mà vẫn không gọi được?

- **App chỉ nghe `127.0.0.1` trong container**: traffic từ ngoài vào bị từ chối. Cho app nghe `0.0.0.0` (Spring Boot mặc định đã vậy).
- **Viết ngược thứ tự**: app nghe 8080 mà viết `-p 8080:80` thì không tới đâu.
- **Cổng host đã bị chiếm**: lỗi "port is already allocated".

## 3. Publish cổng có rủi ro gì?

- Mặc định bind **mọi địa chỉ** của host: chạy DB với `-p 5432:5432` trên VPS là **mở ra Internet**.
- Docker tự ghi luật tường lửa riêng nên **ufw không chặn** được cổng đã publish; muốn lọc thì thêm luật vào chain `DOCKER-USER`.
- Chỉ publish thứ cần ra ngoài (reverse proxy 80/443); DB dùng network nội bộ, hoặc `127.0.0.1:5432:5432`.

## Câu hỏi nối tiếp

- **Container gọi container có cần `-p`?** Không; cùng network thì gọi `db:5432` bằng cổng gốc.
- **Trên Kubernetes thì sao?** Không dùng `-p`; dùng Service và Ingress.
- **`-P` (chữ hoa) làm gì?** Publish mọi cổng `EXPOSE` ra cổng ngẫu nhiên của host; xem bằng `docker port`. Hợp chạy thử, không hợp production.
- **Bẫy:** "Có `EXPOSE 8080` là gọi được từ ngoài." Không có `-p` thì không có gì được mở.
