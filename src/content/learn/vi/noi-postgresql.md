---
title: Nối PostgreSQL
goal: Cho khoản chi nằm trong PostgreSQL, tắt app rồi bật lại vẫn còn.
minutes: 35
---

Ghi vài khoản chi, tắt app, bật lại, gọi `GET /api/expenses`: ra `[]`, tức là danh sách rỗng. `ExpenseRepository` giữ mọi thứ trong một `Map` ở bộ nhớ, nên app tắt là dữ liệu mất hết.

Ở chặng 3 bạn đã dùng PostgreSQL để lưu dữ liệu. Nó là một chương trình riêng, app gửi câu SQL cho nó qua kết nối mạng, kể cả khi cả hai chạy trên cùng một máy. Bài này nối app với PostgreSQL.

## Bật PostgreSQL bằng Docker

Docker chạy một phần mềm trong một môi trường tách riêng gọi là container, có sẵn mọi thứ phần mềm đó cần, nên bạn khỏi tự cài PostgreSQL. Chặng 5 nói kỹ về Docker.

- Windows, macOS: cài [Docker Desktop](https://docs.docker.com/desktop/) rồi mở lên. Windows báo thiếu WSL thì chạy `wsl --install` trong PowerShell quyền quản trị rồi khởi động lại.
- Ubuntu: cài [Docker Engine](https://docs.docker.com/engine/install/ubuntu/), và thêm `sudo` trước các lệnh `docker` bên dưới.

Gõ `docker compose version`, thấy số phiên bản là được. Máy không chạy được Docker thì cài thẳng [PostgreSQL 19](https://www.postgresql.org/download/), vào `psql` bằng tài khoản `postgres`, chạy `create user expenses password 'expenses';` và `create database expenses owner expenses;`, rồi chuyển tới phần tạo bảng.

Tạo `compose.yaml` cạnh `pom.xml`. Khoảng trắng đầu dòng cho biết mục nào nằm trong mục nào, nên giữ nguyên:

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

`volumes` lưu dữ liệu ở ngoài container, nên xoá container thì dữ liệu vẫn còn. `healthcheck` kiểm tra đều đặn xem database sẵn sàng chưa. Bật database, `-d` là chạy nền, `--wait` là đợi tới khi sẵn sàng:

```bash
docker compose up -d --wait
```

## Tạo bảng expense bằng psql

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

Java có sẵn bộ interface để gửi SQL, tên là JDBC. Phần code thực hiện các interface đó cho PostgreSQL nằm trong một thư viện riêng gọi là driver. Thêm starter JDBC của Spring Boot và driver vào `<dependencies>` rồi bấm Sync. `runtime` nghĩa là driver chỉ cần lúc chạy, code của bạn không gọi thẳng tới nó:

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

Mật khẩu đang nằm nguyên văn trong hai file và sẽ theo Git lên GitHub. Ở đây tạm chấp nhận, vì cổng chỉ mở cho máy bạn, dữ liệu là dữ liệu thử, và mật khẩu này không dùng ở đâu khác. Với database thật thì không được làm vậy. Chặng 5 sẽ đưa mật khẩu ra khỏi code.

## Viết lại ExpenseRepository bằng JdbcClient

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

Dấu `"""` mở và đóng một chuỗi nhiều dòng. `.query(Expense.class)` biến mỗi dòng thành một `Expense`, giá trị cột `spent_on` được đưa vào trường `spentOn`. `returning` bảo PostgreSQL trả lại dòng vừa ghi, có cả `id` mới.

`:id` là chỗ trống, `.param("id", id)` điền giá trị vào. Câu SQL và giá trị được gửi riêng, nên ai ghi chú `'; drop table expense; --` thì PostgreSQL vẫn coi đó là chữ. Nếu bạn ghép giá trị vào câu SQL bằng dấu `+` thì đoạn ấy có thể chạy như một lệnh thật và xoá mất bảng. Lỗ hổng đó tên là SQL injection.

Xoá `ExpensesApplicationTests.java` trong `src/test`. File tạo sẵn này khởi động cả app khi chạy test, và từ bài sau nó sẽ báo lỗi nếu không có database.

## Dùng connection pool HikariCP và đọc lỗi kết nối

```mermaid
flowchart LR
    A["Request"] --> B["Controller, Service"]
    B --> C["ExpenseRepository"]
    C -->|"mượn kết nối"| D["HikariCP"]
    D -->|"SQL và giá trị"| E["PostgreSQL"]
    E -->|"các dòng"| C
```

Mở một kết nối tới PostgreSQL khá tốn: đi qua mạng, kiểm tra mật khẩu, rồi PostgreSQL tạo riêng một tiến trình để phục vụ. Thư viện HikariCP mở sẵn một nhóm, mặc định tối đa 10, và mỗi câu SQL ở đây lấy một kết nối, chạy xong thì trả lại. Nhóm kết nối đó gọi là connection pool.

Nó chỉ mở kết nối khi có câu SQL đầu tiên. Vì vậy quên bật database thì app vẫn khởi động, tới request đầu tiên cần database mới trả lỗi 500, và log ghi:

```text
java.net.ConnectException: Connection refused
```

Sai mật khẩu thì log ghi:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

Hãy so tên và mật khẩu trong `compose.yaml` với `application.properties`. Sửa mật khẩu trong `compose.yaml` về sau không có tác dụng, vì PostgreSQL chỉ đọc nó khi tạo database lần đầu.

Còn nếu Docker báo `port is already allocated` hoặc `address already in use` thì cổng 5432 đang bị chương trình khác dùng. Đổi thành `"127.0.0.1:5433:5432"`, và dùng `5433` trong `application.properties`.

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
