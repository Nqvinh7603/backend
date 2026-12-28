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

`-p 8080:80` chuyển traffic từ cổng 8080 của host vào cổng 80 của container. `EXPOSE` chỉ ghi chú app nghe cổng nào. `-P` mở mọi cổng đã `EXPOSE` ra cổng ngẫu nhiên trên host.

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

## 1. Publish cổng container ra host bằng `-p`

Spring Boot in `Tomcat started on port 8080`, còn `localhost:8080` trên máy bạn báo từ chối kết nối. Cổng 8080 đó nằm trong mạng riêng của container. Phải publish bằng `-p` thì máy host mới có đường vào:

```bash
docker run -p 8080:8080 app             # mọi IP của host → container 8080
docker run -p 127.0.0.1:8080:8080 app   # chỉ chính máy host gọi được
docker run -p 9000:8080 app             # host 9000 → container 8080
```

## 2. Có `-p` nhưng vẫn không kết nối được

Xem địa chỉ app đang nghe trước. Traffic đi vào qua card mạng của container, nên app chỉ nghe `127.0.0.1` bên trong sẽ không nhận được. Cho nó nghe `0.0.0.0`; Spring Boot mặc định đã vậy, còn nhiều dev server frontend thì chưa.

Kế đến là sai cổng: app nghe 8080 mà gõ `-p 8080:80` thì cổng 80 không ai nghe. Còn lỗi `port is already allocated` nghĩa là cổng phía host đã có container khác giữ.

## 3. Không publish cổng database ra Internet

Chạy `-p 5432:5432` trên VPS là Postgres nhận kết nối từ cả Internet. Bật ufw cũng không chặn được, vì luật tường lửa Docker tự ghi đi trước ufw. Muốn lọc thì thêm luật vào chain `DOCKER-USER`.

Gọn hơn là không publish DB, vì app cùng network gọi thẳng được. Cần vào từ chính VPS thì dùng `127.0.0.1:5432:5432`. Chỉ reverse proxy nên mở ra ngoài.

## Câu hỏi nối tiếp

- **Container gọi container có cần `-p`?** Không; cùng network thì gọi `db:5432` bằng cổng gốc.
- **Trên Kubernetes thì sao?** Không dùng `-p`; dùng Service và Ingress.
- **Khi nào dùng `-P`?** Lúc chạy thử nhanh, xem cổng được cấp bằng `docker port`. Production cần cổng cố định nên không dùng.
- **Bẫy:** Thêm `EXPOSE 8080` vào Dockerfile thì từ ngoài vẫn không gọi được. Thiếu `-p` thì không cổng nào mở.
