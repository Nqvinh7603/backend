---
title: Docker Compose
goal: Bật cả app, database và cửa HTTPS bằng một lệnh, đúng cách nó sẽ chạy trên server.
minutes: 45
---

Cuối bài trước, app của bạn chạy được trong container rồi tắt ngay, vì trong đó không có database nào ở `localhost`. Lên server thì cần cả database, cả app, thêm một chương trình lo HTTPS. Mỗi lần máy khởi động lại mà phải bật tay ba thứ, đúng thứ tự, đúng mật khẩu, thì sớm muộn cũng sai.

Bạn đã dùng Docker Compose để bật một container từ `compose.yaml`. Bật ba cái cũng là chuyện đó, chỉ là file dài hơn.

## App còn sống không

Khi có nhiều container, Compose phải biết app đã chạy được chưa mới cho người dùng vào. Actuator là thư viện của Spring Boot thêm sẵn đường dẫn `/actuator/health` để Compose hỏi:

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

Người lạ gọi vào chỉ thấy `UP` hay `DOWN`. Mặc định Actuator không đưa phần nào khác ra HTTP. Code đã đổi, nên build lại image bằng lệnh ở bài trước.

## File cho server

Tạo `compose.prod.yaml` cạnh `compose.yaml`. Mỗi mục trong `services` là một container, bắt đầu từ database:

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

Với `restart: unless-stopped`, container chết hay máy khởi động lại thì Docker tự bật lại, trừ khi chính bạn đã tắt nó. `${DB_PASSWORD:?...}` lấy từ file `.env` nằm cạnh, thiếu thì Compose dừng và in câu phía sau. Không có `ports`, nên từ ngoài không vào được database.

Viết tiếp xuống dưới, app:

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

Phần `environment` chính là các biến mà `application.properties` đang chờ. `depends_on` với `service_healthy` nghĩa là đợi database trả lời được rồi mới bật app. Dòng dài trong `healthcheck` làm việc của `curl`: gửi một request tới `/actuator/health/readiness` rồi tìm chữ `"UP"`. `mem_limit` cho app dùng tối đa 512 MB.

## Caddy đứng ở cửa

Service cuối cùng là `caddy`. Nó nhận HTTPS từ bên ngoài rồi chuyển request cho `app`, loại chương trình này gọi là reverse proxy:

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

`${HTTP_PORT:-80}` là không đặt gì thì dùng 80. Caddy đọc cấu hình từ `Caddyfile`, tạo file đó ngay cạnh. Nó dặn nén câu trả lời và chuyển request cho `app` ở cổng 8080:

```text file="Caddyfile"
{$SITE_ADDRESS} {
	encode zstd gzip
	reverse_proxy app:8080
}
```

Hai biến mới cũng phải có tên trong `.env.example`, thêm vào đầu file:

```text file=".env.example"
# Your domain. Use localhost to try the whole setup on your own machine.
SITE_ADDRESS=expenses.example.com

# The image that GitHub Actions pushed. To go back to an older version, replace latest with the id of a commit.
APP_IMAGE=ghcr.io/your-github-name/expense-tracker:latest
```

## Vì sao ghi db mà không ghi localhost

```mermaid
flowchart LR
    A["Trình duyệt"] -->|"HTTPS"| B["caddy"]
    subgraph N["Mạng riêng của Compose"]
        B -->|"app:8080"| C["app"]
        C -->|"db:5432"| D["db"]
    end
    D --> E["Volume db-data"]
```

Trong container, `localhost` là chính container đó. Container `app` không có PostgreSQL nào, vì vậy bài trước nó mới báo lỗi.

Compose tạo một mạng riêng cho ba container, và Docker trả lời câu hỏi "`db` ở địa chỉ nào". Địa chỉ có thể đổi mỗi lần tạo lại container, còn tên service thì không. Nên `DB_URL` ghi `db:5432`, `Caddyfile` ghi `app:8080`.

## Đừng bật nó trong thư mục dự án

Compose đặt tên volume theo tên thư mục. Hai file cùng thư mục, cùng có `db-data`, là dùng chung một database. PostgreSQL chỉ đọc `POSTGRES_PASSWORD` lúc tạo database lần đầu, nên nó vẫn giữ mật khẩu cũ và từ chối mật khẩu mới trong `.env`:

```text
FATAL: password authentication failed for user "expenses"
```

Vì vậy phần dưới dùng một thư mục riêng. Và dù ở thư mục nào, đừng gõ `down -v` theo thói quen. `down` bỏ container và mạng, thêm `-v` là xoá luôn volume, tức là xoá database mà không hỏi lại.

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
