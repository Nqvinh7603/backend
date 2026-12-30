---
title: Docker Compose
goal: Chạy app, database và Caddy (HTTPS) bằng một lệnh, đúng cách sẽ chạy trên server.
minutes: 45
---

Cuối bài trước, app chạy trong container rồi tắt ngay, vì trong đó không có database ở `localhost`. Server cần cả database, app và một chương trình nhận HTTPS. Docker Compose bật cả ba bằng một lệnh, theo cấu hình trong một file.

## Thêm health check cho app bằng Spring Boot Actuator

**Health check là request Compose dùng để biết app đã sẵn sàng nhận request chưa.**

Thư viện Actuator của Spring Boot thêm sẵn đường dẫn `/actuator/health` cho việc này:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-actuator</artifactId>
        </dependency>
```

Request kiểm tra không có token, nên cho phép riêng đường dẫn này trong `SecurityConfig`, ngay trên dòng `.anyRequest()`:

```java file="src/main/java/com/example/expenses/auth/SecurityConfig.java"
.requestMatchers("/actuator/health/**").permitAll()
```

Người chưa đăng nhập chỉ thấy `UP` (hoạt động) hay `DOWN` (có lỗi). Mặc định Actuator không đưa phần nào khác ra HTTP. Sửa xong, build lại image bằng lệnh ở bài trước.

## Viết compose.prod.yaml cho database và app

**Mỗi mục trong `services` là một container, và app chỉ bật sau khi health check của database đạt.**

Tạo `compose.prod.yaml` cạnh `compose.yaml`, bắt đầu từ database:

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

- `restart: unless-stopped`: Docker tự bật lại container khi nó lỗi hoặc máy khởi động lại, trừ khi bạn đã tắt nó.
- `${DB_PASSWORD:?...}`: lấy từ file `.env` nằm cạnh. Nếu thiếu, Compose dừng và in câu sau dấu `?`.
- `pg_isready` kiểm tra PostgreSQL đã nhận kết nối chưa. Không có `ports` nên từ ngoài không kết nối được vào database.

Viết tiếp service `app` xuống dưới:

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

- `depends_on` với `service_healthy`: chờ database đạt health check rồi mới bật app.
- Dòng dài trong `healthcheck`: gửi một request thay cho `curl` rồi tìm chữ `"UP"`.
- `mem_limit`: app dùng tối đa 512 MB.

## Dùng Caddy làm reverse proxy nhận HTTPS

**Caddy nhận request HTTPS từ bên ngoài rồi chuyển cho `app`, và tự lấy, tự gia hạn chứng chỉ.**

Chương trình như vậy gọi là reverse proxy:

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

`${HTTP_PORT:-80}` nghĩa là dùng cổng 80 nếu bạn không đặt biến `HTTP_PORT`. Tạo thêm `Caddyfile` cùng thư mục, bảo Caddy nén câu trả lời và chuyển request cho `app`:

```text file="Caddyfile"
{$SITE_ADDRESS} {
	encode zstd gzip
	reverse_proxy app:8080
}
```

Thêm hai biến mới vào đầu file `.env.example`:

```text file=".env.example"
# Your domain. Use localhost to try the whole setup on your own machine.
SITE_ADDRESS=expenses.example.com

# The image that GitHub Actions pushed. To go back to an older version, replace latest with the id of a commit.
APP_IMAGE=ghcr.io/your-github-name/expense-tracker:latest
```

## Gọi container khác bằng tên service thay cho localhost

**Trong container, `localhost` là chính container đó. Muốn gọi container khác thì dùng tên service.**

```mermaid
flowchart LR
    A["Trình duyệt"] -->|"HTTPS"| B["caddy"]
    subgraph N["Mạng riêng của Compose"]
        B -->|"app:8080"| C["app"]
        C -->|"db:5432"| D["db"]
    end
    D --> E["Volume db-data"]
```

Vì vậy ở bài trước app không kết nối được. Compose tạo một mạng riêng, trong đó Docker đổi tên service như `db` thành địa chỉ IP của container.

Địa chỉ này có thể đổi khi tạo lại container, còn tên service thì không.

## Chạy ở thư mục riêng để không dùng chung volume

**Hai file compose nằm cùng thư mục và cùng khai báo `db-data` thì dùng chung một database.**

Compose ghép tên thư mục vào trước tên volume. PostgreSQL chỉ đọc `POSTGRES_PASSWORD` lúc tạo database lần đầu, nên database cũ từ chối mật khẩu mới trong `.env`:

```text
FATAL: password authentication failed for user "expenses"
```

Vì vậy phần "Tự làm" dùng thư mục riêng.

Đừng gõ `docker compose down -v` theo thói quen: `down` xoá container và mạng, thêm `-v` thì xoá cả volume, tức là mất database mà không được hỏi lại.

## Tự làm

1. Cạnh thư mục dự án, tạo thư mục `expenses-server`. Chép vào đó `compose.prod.yaml`, `Caddyfile`, và `.env.example` đổi tên thành `.env`. Server thật cũng chỉ cần ba file đó, không cần source code.
2. Sửa `.env`. Hai bí mật lấy từ lệnh `openssl` ghi trong file (Windows: chạy trong Git Bash):

```text
SITE_ADDRESS=localhost
APP_IMAGE=expense-tracker:local
HTTP_PORT=8081
HTTPS_PORT=8443
```

3. Trong thư mục đó, bật các container rồi gọi thử health check (PowerShell: dùng `curl.exe`):

```bash
docker compose -f compose.prod.yaml up -d --wait
docker compose -f compose.prod.yaml ps
curl -k https://localhost:8443/actuator/health
```

`-k` bỏ qua việc kiểm tra chứng chỉ, vì với `localhost` Caddy tự ký chứng chỉ. Chỉ dùng nó trên máy mình.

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
`ports` chỉ cần khi muốn kết nối từ ngoài mạng của Compose. Các container cùng mạng gọi thẳng nhau.
::::

::::deep[Bỏ `condition: service_healthy` ở app thì sao?]
App có thể bật trước khi PostgreSQL sẵn sàng, không nối được và tắt. `restart` sẽ bật lại nên cuối cùng app vẫn chạy, nhưng log có nhiều lỗi kết nối.
::::

::::deep[Đổi `DB_PASSWORD` trong `.env` rồi `up` lại thì sao?]
App dùng mật khẩu mới, database vẫn giữ mật khẩu cũ, nên app không kết nối được. Muốn đổi mật khẩu thì phải đổi cả trong PostgreSQL bằng `ALTER ROLE`.
::::

## Khi phỏng vấn hỏi

:::interview[Trong Docker Compose, app tìm thấy database bằng cách nào?]{level=junior}
**Bằng tên service. Compose đặt các container vào chung một mạng và Docker đổi tên thành địa chỉ.**

Dùng `localhost` là sai, vì trong container nó chỉ chính container đó. Database không cần mở cổng ra ngoài. App chờ database sẵn sàng nhờ `depends_on` với `service_healthy`.
:::
