---
title: "Port mapping trong Docker là gì? -p, EXPOSE và -P khác nhau thế nào?"
level: junior
access: free
order: 260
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
---

## Trả lời ngắn

**Port mapping** `-p 8080:80` chuyển traffic tới **cổng 8080 của host** vào **cổng 80 của container**; thứ tự luôn là **`host:container`**. `EXPOSE` trong Dockerfile **chỉ là ghi chú**, không mở gì.

```mermaid
flowchart TD
  U["Client ngoài máy"] -->|"host-ip:8080"| H["Host, cổng 8080"]
  H -->|"-p 8080:80"| C["Container, cổng 80"]
  C --> A["App phải nghe 0.0.0.0"]
  O["Container cùng network"] -->|"gọi thẳng cổng 80"| C
```

**3 ý phải nói:**

1. **`-p host:container`**, mặc định bind **mọi IP** của host; `-P` publish cổng đã `EXPOSE` ra **cổng ngẫu nhiên**.
2. Publish rồi vẫn không gọi được: thường do app nghe **`127.0.0.1`** thay vì **`0.0.0.0`** trong container.
3. Đừng publish DB ra mọi IP (dùng `127.0.0.1:5432:5432`): **ufw không chặn** được cổng Docker publish.

## 1. Các cách viết `-p`?

```bash
docker run -p 8080:8080 app             # mọi IP của host (0.0.0.0 và ::) → container 8080
docker run -p 127.0.0.1:8080:8080 app   # chỉ máy host gọi được
docker run -p 9000:8080 app             # host 9000 → container 8080
docker run -p 8080 app                  # host chọn cổng ngẫu nhiên; xem bằng docker port
docker run -p 5000:5000/udp app         # UDP
```

## 2. Vì sao publish rồi mà vẫn không gọi được?

- **App chỉ lắng nghe `127.0.0.1` trong container**: traffic tới từ ngoài namespace bị từ chối. Cho app lắng nghe `0.0.0.0` (Spring Boot mặc định đã vậy, dev server Node/Python thì hay không).
- **Đảo thứ tự**: `-p 80:8080` khi app nghe 8080 nghĩa là host 80 → container 8080; viết ngược thì không tới đâu.
- **Cổng host đã bị chiếm**: lỗi "port is already allocated".
- Kiểm bằng `docker port <container>` và `curl localhost:8080` ngay trên host.

## 3. Publish cổng có rủi ro gì?

- Mặc định bind **mọi địa chỉ** của host: database chạy `-p 5432:5432` trên VPS là **mở ra Internet**.
- Docker ghi rule iptables riêng, traffic tới cổng đã publish **đi trước luật của ufw**; chặn bằng ufw không có tác dụng.
- Cách làm đúng: chỉ publish cái cần ra ngoài (reverse proxy 80/443); DB, Redis dùng **network nội bộ**, hoặc `127.0.0.1:5432:5432` nếu chỉ cần truy cập từ host.

## 4. Khi nào không cần port mapping?

| Tình huống | Cách gọi |
|---|---|
| Container gọi container cùng network | `db:5432`, cổng gốc, không cần `-p` |
| Bên ngoài host gọi vào | Cần `-p` (hoặc `--network host`) |
| Trên Kubernetes | Không dùng `-p`; dùng Service, Ingress/Gateway |

## Câu hỏi nối tiếp

- **`--network host` thì sao?** Không có NAT, không cần `-p`, nhưng mất cô lập cổng; hai container cùng cổng sẽ đụng nhau.
- **Compose viết thế nào?** `ports: ["127.0.0.1:5432:5432"]`; nhớ đặt trong dấu nháy vì YAML có thể hiểu sai dạng `xx:yy`.
- **Bẫy:** "Có `EXPOSE 8080` là gọi được từ ngoài." Không có `-p` thì không có gì được mở.

::::deep[Đặt mặc định an toàn cho cả máy]
Trên máy dev hay VPS một người dùng, có thể đổi địa chỉ bind mặc định để lỡ quên `127.0.0.1` cũng không mở ra ngoài:

```json
{ "ip": "127.0.0.1" }
```

Đặt trong `/etc/docker/daemon.json` rồi restart Docker: cổng publish trên bridge mặc định chỉ bind loopback. Với network tự tạo dùng tuỳ chọn `com.docker.network.bridge.host_binding_ipv4`. Muốn lọc traffic tới container bằng iptables, thêm rule vào chain `DOCKER-USER`, chain Docker chừa riêng cho người dùng.

Từ Docker Engine 28.0, cổng publish vào `127.0.0.1` không còn bị máy khác trong cùng mạng L2 gọi tới được nữa; bản cũ hơn có lỗ hổng này.
::::
