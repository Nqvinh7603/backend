---
title: Docker Compose
goal: Bật cả app, database và cửa HTTPS bằng một lệnh, đúng cách nó sẽ chạy trên server.
minutes: 45
---

Image của bạn chạy được, nhưng nó tìm database ở `localhost` và không thấy. Trên server còn cần thêm một chương trình lo HTTPS. Bật tay ba container theo đúng thứ tự, đúng mật khẩu, sau mỗi lần khởi động lại máy là việc rất dễ sai.

## Nói dễ hiểu

**Docker Compose** đọc một file YAML ghi mọi container bạn cần, rồi bật, nối và tắt chúng cùng nhau. Mỗi mục trong `services` là một container.

Bạn đã có `compose.yaml` để bật database lúc viết code. Giờ ta viết file thứ hai cho server, gồm ba service:

| Service | Việc |
| --- | --- |
| `db` | PostgreSQL |
| `app` | Image bạn vừa build |
| `caddy` | Nhận HTTPS từ bên ngoài rồi chuyển cho `app` |

Chương trình đứng ở cửa như `caddy` gọi là **reverse proxy**.

## Viết thử

**Bước 1.** Compose cần một chỗ để hỏi "app sống chưa?". **Actuator** là thư viện của Spring Boot thêm sẵn đường dẫn `/actuator/health` cho việc đó:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-actuator</artifactId>
        </dependency>
```

Người hỏi không có token, nên mở riêng đường dẫn này trong `SecurityConfig`, ngay trên dòng `.anyRequest()`:

```java file="src/main/java/com/example/expenses/auth/SecurityConfig.java"
.requestMatchers("/actuator/health/**").permitAll()
```

Người lạ gọi vào chỉ thấy `UP` hay `DOWN`, không thấy chi tiết. Mặc định Actuator không đưa phần nào khác ra HTTP. Build lại image bằng lệnh ở bài trước, vì code đã đổi.

**Bước 2.** Tạo `compose.prod.yaml` cạnh `compose.yaml`, bắt đầu từ database:

```yaml file="compose.prod.yaml"
services:
  db:
    image: postgres:19
    restart: unless-stopped
    environment:
      POSTGRES_DB: expenses
      POSTGRES_USER: expenses
      POSTGRES_PASSWORD: ${DB_PASSWORD:?Set DB_PASSWORD in .env}
    # No ports: only the other containers can reach the database.
    volumes:
      - db-data:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U expenses -d expenses"]
      interval: 5s
      timeout: 3s
      retries: 10
```

- `restart: unless-stopped`: container chết hay máy khởi động lại thì Docker tự bật lại, trừ khi chính bạn đã tắt nó.
- `${DB_PASSWORD:?...}`: lấy từ file `.env` nằm cạnh. Thiếu thì Compose dừng và in câu phía sau.
- Không có `ports`, nên từ ngoài không vào được database.

**Bước 3.** Thêm app:

```yaml file="compose.prod.yaml"
  app:
    image: ${APP_IMAGE:?Set APP_IMAGE in .env}
    restart: unless-stopped
    environment:
      # "db" is the service name above. Compose turns it into an address.
      DB_URL: jdbc:postgresql://db:5432/expenses
      DB_USER: expenses
      DB_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET:?Set JWT_SECRET in .env}
    mem_limit: 512m
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      # The image has no curl, so bash opens the connection itself.
      test:
        - CMD
        - bash
        - -c
        - exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /actuator/health/readiness HTTP/1.0\r\n\r\n' >&3 && grep -q '"UP"' <&3
      interval: 10s
      timeout: 3s
      start_period: 60s
      start_interval: 2s
      retries: 3
```

- `environment` chính là các biến môi trường mà `application.properties` đang chờ.
- `depends_on` với `service_healthy`: đợi database trả lời được rồi mới bật app.
- `healthcheck` gửi một request tới `/actuator/health/readiness` và tìm chữ `"UP"`. Dòng dài đó làm việc của `curl`.
- `mem_limit`: app dùng tối đa 512 MB.

**Bước 4.** Thêm cửa vào, và khai báo volume:

```yaml file="compose.prod.yaml"
  caddy:
    image: caddy:2.11-alpine
    restart: unless-stopped
    environment:
      SITE_ADDRESS: ${SITE_ADDRESS:?Set SITE_ADDRESS in .env}
    ports:
      - "${HTTP_PORT:-80}:80"
      - "${HTTPS_PORT:-443}:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      # The certificates live here. Losing this volume means asking for new ones.
      - caddy-data:/data
    depends_on:
      app:
        condition: service_healthy

volumes:
  db-data:
  caddy-data:
```

`${HTTP_PORT:-80}` nghĩa là không đặt gì thì dùng 80. Caddy đọc file `Caddyfile`, tạo nó cạnh đó:

```text file="Caddyfile"
{$SITE_ADDRESS} {
	encode zstd gzip
	reverse_proxy app:8080
}
```

Request tới địa chỉ này thì nén câu trả lời, và chuyển cho `app` ở cổng 8080.

**Bước 5.** Thêm vào đầu `.env.example`:

```text file=".env.example"
# Your domain. Use localhost to try the whole setup on your own machine.
SITE_ADDRESS=expenses.example.com

# The image that GitHub Actions pushed. To go back to an older version, replace latest with the id of a commit.
APP_IMAGE=ghcr.io/your-github-name/expense-tracker:latest
```

## Bên trong máy

```mermaid
flowchart LR
    A["Trình duyệt"] -->|"HTTPS"| B["caddy"]
    subgraph N["Mạng riêng của Compose"]
        B -->|"app:8080"| C["app"]
        C -->|"db:5432"| D["db"]
    end
    D --> E["Volume db-data"]
```

Compose tạo một mạng riêng cho ba container. Mỗi container có địa chỉ riêng, và Docker trả lời câu hỏi "`db` ở địa chỉ nào". Địa chỉ đổi sau mỗi lần tạo lại, còn cái tên thì không.

Trong container, `localhost` là **chính container đó**. Trong container `app` không có PostgreSQL nào, nên bài trước app mới báo lỗi.

## Chỗ hay sai

**Chạy bản server ngay trong thư mục dự án.** Compose đặt tên volume theo tên thư mục. Hai file cùng thư mục, cùng có `db-data`, nên dùng **chung một database**. PostgreSQL chỉ đọc `POSTGRES_PASSWORD` lúc tạo database lần đầu, tức là mật khẩu cũ vẫn còn hiệu lực:

```text
FATAL: password authentication failed for user "expenses"
```

Vì vậy phần dưới dùng một thư mục riêng.

**Gõ `down -v` theo thói quen.** `down` bỏ container và mạng, dữ liệu còn. Thêm `-v` là xoá luôn volume, tức là **xoá database**, không hỏi lại.

## Tự làm

1. Cạnh thư mục dự án, tạo thư mục `expenses-server`. Chép vào đó `compose.prod.yaml`, `Caddyfile`, và `.env.example` đổi tên thành `.env`. Server sau này cũng chỉ có chừng đó, không có source code.
2. Sửa `.env`. Hai bí mật lấy từ lệnh `openssl` ghi trong file (Windows: chạy trong Git Bash):

```text
SITE_ADDRESS=localhost
APP_IMAGE=expense-tracker:local
HTTP_PORT=8081
HTTPS_PORT=8443
```

3. Trong thư mục đó, bật lên rồi hỏi thăm (PowerShell: `curl.exe`):

```bash
docker compose -f compose.prod.yaml up -d --wait
docker compose -f compose.prod.yaml ps
curl -k https://localhost:8443/actuator/health
```

`-k` bỏ qua việc kiểm tra chứng chỉ, vì với `localhost` Caddy tự ký. Chỉ dùng nó trên máy mình.

4. Lưu dòng này vào `user.json`:

```json
{"email": "lan@example.com", "password": "correct horse battery"}
```

Đăng ký, tắt hết, bật lại, rồi đếm:

```bash
curl -k --json "@user.json" https://localhost:8443/api/auth/register
docker compose -f compose.prod.yaml down
docker compose -f compose.prod.yaml up -d --wait
docker compose -f compose.prod.yaml exec db psql -U expenses -d expenses -c "select count(*) from app_user"
```

Bạn đã đúng khi `curl` trả `"status":"UP"`, cột `PORTS` chỉ có mũi tên `->` ở dòng `caddy`, và phép đếm ra 1. App lỗi thì xem `docker compose -f compose.prod.yaml logs app`.

## Tự kiểm tra

::::deep[Vì sao `DB_URL` ghi `db:5432` mà không cần mở cổng cho database?]
`ports` là mở cửa ra ngoài máy. Các container cùng mạng gọi thẳng nhau, không đi qua cửa đó.
::::

::::deep[Bỏ `condition: service_healthy` ở app thì sao?]
App có thể bật trước khi PostgreSQL sẵn sàng, không nối được và tắt. `restart` sẽ bật lại nên cuối cùng vẫn chạy, nhưng log đầy lỗi giả.
::::

::::deep[Đổi `DB_PASSWORD` trong `.env` rồi `up` lại thì sao?]
App dùng mật khẩu mới, database vẫn giữ mật khẩu cũ, nên app không vào được. Muốn đổi thật thì phải đổi cả trong PostgreSQL bằng `ALTER ROLE`.
::::

## Khi phỏng vấn hỏi

:::interview[Trong Docker Compose, app tìm thấy database bằng cách nào?]{level=junior}
**Bằng tên service. Compose đặt các container vào chung một mạng và Docker đổi tên thành địa chỉ.**

Dùng `localhost` là sai, vì trong container nó chỉ chính container đó. Database không cần mở cổng ra ngoài. App chờ database khoẻ qua `depends_on` với `service_healthy`.
:::
