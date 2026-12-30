---
title: Nối PostgreSQL
goal: Cho khoản chi nằm trong PostgreSQL, tắt app rồi bật lại vẫn còn.
minutes: 35
---

Ghi vài khoản chi, tắt app, bật lại, gọi `GET /api/expenses`: ra danh sách rỗng `[]`, vì `ExpenseRepository` giữ mọi thứ trong một `Map` ở bộ nhớ. Bài này cho app lưu vào PostgreSQL, một chương trình riêng nhận câu SQL qua kết nối mạng, kể cả khi cùng chạy trên một máy.

## Bật PostgreSQL bằng Docker

**Docker chạy PostgreSQL trong container, còn dữ liệu nằm ngoài container nên xoá container vẫn còn.**

Container là một môi trường tách riêng, có sẵn mọi thứ phần mềm cần. Chặng 6 nói kỹ.

- Windows, macOS: cài [Docker Desktop](https://docs.docker.com/desktop/) rồi mở lên. Windows báo thiếu WSL thì chạy `wsl --install` trong PowerShell quyền quản trị rồi khởi động lại.
- Ubuntu: cài [Docker Engine](https://docs.docker.com/engine/install/ubuntu/), thêm `sudo` trước các lệnh `docker` bên dưới.
- Không chạy được Docker: cài [PostgreSQL 19](https://www.postgresql.org/download/), vào `psql` bằng tài khoản `postgres`, chạy `create user expenses password 'expenses';` và `create database expenses owner expenses;`, rồi chuyển tới phần tạo bảng.

Gõ `docker compose version`, thấy số phiên bản là được. Tạo `compose.yaml` cạnh `pom.xml`, giữ nguyên khoảng trắng đầu dòng vì nó cho biết mục nào nằm trong mục nào:

```yaml file="compose.yaml"
services:
  db:
    image: postgres:19
    environment:
      POSTGRES_DB: expenses
      POSTGRES_USER: expenses
      POSTGRES_PASSWORD: expenses
    ports:
      # 127.0.0.1 means that only this machine can connect
      - "127.0.0.1:5432:5432"
    volumes:
      # Since PostgreSQL 18 this is /var/lib/postgresql, not /var/lib/postgresql/data
      - db-data:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U expenses -d expenses"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  db-data:
```

`volumes` lưu dữ liệu, `healthcheck` kiểm tra đều đặn xem database sẵn sàng chưa. Bật database, `-d` là chạy nền, `--wait` là đợi tới khi sẵn sàng:

```bash
docker compose up -d --wait
```

## Tạo bảng expense bằng psql

**Bảng `expense` do bạn tạo, bằng một câu SQL dán vào `psql`.**

Mở `psql` (không dùng Docker thì bỏ phần `docker compose exec db`, thêm `-h localhost`):

```bash
docker compose exec db psql -U expenses -d expenses
```

Lưu câu này vào `table.sql`, dán vào `psql`, thấy `CREATE TABLE` là xong. Gõ `\q` để thoát:

```sql file="table.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

## Cấu hình Spring Boot kết nối PostgreSQL

**Spring Boot cần hai thư viện và ba dòng cấu hình để kết nối được PostgreSQL.**

JDBC là bộ interface có sẵn của Java để gửi SQL. Phần code thực hiện nó cho PostgreSQL là một thư viện riêng, gọi là driver, chỉ cần lúc chạy (`runtime`). Thêm vào `<dependencies>` rồi bấm Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-jdbc</artifactId>
        </dependency>
        <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <scope>runtime</scope>
        </dependency>
```

Trong `application.properties`, ghi địa chỉ và tài khoản:

```properties file="src/main/resources/application.properties"
# The same name, user and password as in compose.yaml.
spring.datasource.url=jdbc:postgresql://localhost:5432/expenses
spring.datasource.username=expenses
spring.datasource.password=expenses
```

Mật khẩu này sẽ theo Git lên GitHub. Ở đây tạm chấp nhận, vì cổng chỉ mở cho máy bạn, dữ liệu là dữ liệu thử, và mật khẩu không dùng ở đâu khác. Với database thật thì không được làm vậy, chặng 6 sẽ đưa nó ra khỏi code.

## Viết lại ExpenseRepository bằng JdbcClient

**Giá trị đưa vào bằng `.param` được gửi riêng với câu SQL, nên chữ người dùng gõ không chạy thành lệnh.**

`JdbcClient` của Spring gửi câu SQL và nhận kết quả. Các hàm giữ nguyên tên, nên `ExpenseService` không phải sửa:

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

@Repository
public class ExpenseRepository {

    private final JdbcClient jdbc;

    public ExpenseRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Expense> findAll() {
        return jdbc.sql("select id, spent_on, note, amount from expense order by spent_on desc, id desc")
                .query(Expense.class)
                .list();
    }

    public Expense findById(Long id) {
        return jdbc.sql("select id, spent_on, note, amount from expense where id = :id")
                .param("id", id)
                .query(Expense.class)
                .optional()
                .orElse(null);
    }

    public Expense save(Expense expense) {
        return jdbc.sql("""
                        insert into expense (spent_on, note, amount)
                        values (:spentOn, :note, :amount)
                        returning id, spent_on, note, amount
                        """)
                .param("spentOn", expense.spentOn())
                .param("note", expense.note())
                .param("amount", expense.amount())
                .query(Expense.class)
                .single();
    }

    public void deleteById(Long id) {
        jdbc.sql("delete from expense where id = :id").param("id", id).update();
    }
}
```

| Trong code | Nghĩa |
| --- | --- |
| `"""` | Mở và đóng một chuỗi nhiều dòng |
| `:id` | Chỗ trống, `.param("id", id)` điền giá trị vào |
| `.query(Expense.class)` | Biến mỗi dòng thành một `Expense`, cột `spent_on` vào trường `spentOn` |
| `returning` | Trả lại dòng vừa ghi, có cả `id` mới |

Ai ghi chú `'; drop table expense; --` thì PostgreSQL vẫn coi đó là chữ. Ghép giá trị vào câu SQL bằng dấu `+` thì đoạn ấy có thể chạy thật và xoá mất bảng. Lỗ hổng đó tên là SQL injection.

Xoá `ExpensesApplicationTests.java` trong `src/test`. File này khởi động cả app, nên từ bài sau nó báo lỗi nếu không có database.

## Dùng connection pool HikariCP và đọc lỗi kết nối

**HikariCP mở sẵn một nhóm kết nối để các câu SQL dùng lại, vì mở một kết nối mới khá tốn.**

```mermaid
flowchart LR
    A["Request"] --> B["Controller, Service"]
    B --> C["ExpenseRepository"]
    C -->|"mượn kết nối"| D["HikariCP"]
    D -->|"SQL và giá trị"| E["PostgreSQL"]
    E -->|"các dòng"| C
```

Mở mới phải đi qua mạng, kiểm tra mật khẩu, rồi PostgreSQL tạo riêng một tiến trình. Nhóm mở sẵn gọi là connection pool, mặc định tối đa 10. Mỗi câu SQL ở đây mượn một kết nối rồi trả lại.

Pool chỉ mở kết nối khi có câu SQL đầu tiên. Quên bật database thì app vẫn khởi động, tới request đầu tiên cần database mới trả lỗi 500, và log ghi:

```text
java.net.ConnectException: Connection refused
```

Sai mật khẩu thì log ghi dòng dưới. Hãy so `compose.yaml` với `application.properties`:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

- Sửa mật khẩu trong `compose.yaml` về sau không có tác dụng, vì PostgreSQL chỉ đọc nó khi tạo database lần đầu.
- Docker báo `port is already allocated` hoặc `address already in use` thì cổng 5432 đang bị chương trình khác dùng. Đổi thành `"127.0.0.1:5433:5432"` và dùng `5433` trong `application.properties`.

## Tự làm

1. Chạy app, gửi từ `requests.http`:

```http file="requests.http"
### Thêm khoản chi
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### Xem tất cả
GET http://localhost:8080/api/expenses
```

2. Tắt app, bật lại, gửi lại `GET`. Bằng curl (Windows gõ `curl.exe`):

```bash
curl http://localhost:8080/api/expenses
```

3. Tắt app, chạy `docker compose down`, bật lại cả hai, gửi `GET`.

Bạn đã đúng khi ba lần `GET` ra cùng một dòng:

```json
[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}]
```

## Tự kiểm tra

::::deep[Vì sao đổi hẳn chỗ chứa dữ liệu mà `ExpenseService` không phải sửa?]
Các hàm nó gọi giữ nguyên tên, tham số và kiểu trả về.
::::

::::deep[Chuyện gì xảy ra nếu 11 câu SQL cần chạy cùng lúc mà pool có 10 kết nối?]
Câu thứ 11 chờ một kết nối được trả. Quá 30 giây (mặc định) thì HikariCP ném lỗi.
::::

::::deep[Vì sao gọi `docker compose down` mà dữ liệu vẫn còn?]
Lệnh đó xoá container, còn dữ liệu nằm ở volume bên ngoài container. Thêm `-v` mới xoá cả volume.
::::

## Khi phỏng vấn hỏi

:::interview[Connection pool là gì, vì sao cần nó?]{level=junior}
**Là một nhóm kết nối database mở sẵn để dùng lại, vì mở mới cho từng câu SQL rất tốn thời gian.**

Pool còn giới hạn số kết nối, để lúc nhiều request database không quá tải. Spring Boot dùng HikariCP, mặc định tối đa 10.
:::
