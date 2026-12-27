---
title: Nối PostgreSQL
goal: Cho khoản chi nằm trong PostgreSQL, tắt app rồi bật lại vẫn còn.
minutes: 35
---

Bạn thêm vài khoản chi, tắt app, bật lại, rồi gọi `GET /api/expenses`. Kết quả là `[]`. `ExpenseRepository` giữ dữ liệu trong một `Map` ở bộ nhớ, nên chương trình tắt là mất.

## Nói dễ hiểu

PostgreSQL là một chương trình riêng. App nói chuyện với nó qua mạng, kể cả khi cả hai ở cùng một máy. Phía Java có hai mảnh:

- **JDBC**: bộ interface có sẵn của Java để gửi SQL.
- **Driver**: thư viện viết phần ruột cho các interface đó, dành cho PostgreSQL.

Để khỏi cài PostgreSQL bằng tay, bạn dùng **Docker**: công cụ chạy một phần mềm trong chiếc hộp riêng, có sẵn mọi thứ nó cần. Chặng 5 giải thích kỹ hơn.

## Viết thử

**Bước 1: cài Docker.**

- **Windows, macOS**: cài [Docker Desktop](https://docs.docker.com/desktop/) rồi mở lên. Windows báo thiếu WSL thì chạy `wsl --install` trong PowerShell quyền quản trị rồi khởi động lại.
- **Ubuntu**: cài [Docker Engine](https://docs.docker.com/engine/install/ubuntu/), và thêm `sudo` trước các lệnh `docker` bên dưới.

Gõ `docker compose version`, thấy số phiên bản là được.

Không chạy được Docker thì cài thẳng [PostgreSQL 19](https://www.postgresql.org/download/), bỏ qua bước 2. Trong `psql`, tài khoản `postgres`, chạy `create user expenses password 'expenses';` và `create database expenses owner expenses;`.

**Bước 2: bật database.** Tạo `compose.yaml` ở thư mục gốc của project, cạnh `pom.xml`:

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

`volumes` cất dữ liệu ở ngoài chiếc hộp, nên bỏ hộp đi thì dữ liệu vẫn còn. `healthcheck` hỏi đều đặn xem database sẵn sàng chưa.

```bash
docker compose up -d --wait
```

`-d` là chạy nền, `--wait` là đợi tới khi sẵn sàng.

**Bước 3: thêm hai thư viện** vào `<dependencies>`, rồi bấm Sync:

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

`runtime` nghĩa là chỉ cần lúc chạy: code của bạn không gọi thẳng tới driver.

**Bước 4: chỉ đường tới database**, trong `application.properties`:

```properties file="src/main/resources/application.properties"
# The same name, user and password as in compose.yaml.
spring.datasource.url=jdbc:postgresql://localhost:5432/expenses
spring.datasource.username=expenses
spring.datasource.password=expenses
```

**Bước 5: viết lại `ExpenseRepository`.** Tên hàm giữ nguyên.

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

- `:id` là chỗ trống, `.param("id", id)` điền giá trị.
- `.query(Expense.class)` biến mỗi dòng thành một `Expense`, cột `spent_on` vào `spentOn`.
- `returning` bảo PostgreSQL trả lại dòng vừa ghi, có cả `id` mới.
- `"""` mở và đóng một chuỗi nhiều dòng.

Xoá `ExpensesApplicationTests.java` trong `src/test`. File tạo sẵn này bật cả app, nên từ bài sau nó đòi database.

**Bước 6: tạo bảng.** Mở `psql`, chương trình gõ SQL đi kèm PostgreSQL (không dùng Docker thì bỏ phần `docker compose exec db`, thêm `-h localhost`):

```bash
docker compose exec db psql -U expenses -d expenses
```

Lưu câu này vào `table.sql`, rồi dán vào `psql`. Máy đáp `CREATE TABLE`. Gõ `\q` để thoát.

```sql file="table.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

## Bên trong máy

```mermaid
flowchart LR
    A["Request"] --> B["Controller, Service"]
    B --> C["ExpenseRepository"]
    C -->|"mượn kết nối"| D["HikariCP"]
    D -->|"SQL và giá trị"| E["PostgreSQL"]
    E -->|"các dòng"| C
```

**Lúc khởi động**, Spring Boot thấy thư viện JDBC và ba dòng cấu hình, nên tạo bean `JdbcClient` và đưa cho repository.

**Ở câu SQL đầu tiên**, thư viện HikariCP mở kết nối tới PostgreSQL. Việc này tốn công: qua mạng, kiểm tra mật khẩu, và PostgreSQL tạo riêng một tiến trình để phục vụ. Vì vậy HikariCP giữ sẵn một nhóm, mặc định tối đa 10, gọi là **connection pool**. Mỗi câu SQL ở đây mượn một cái rồi trả.

**Câu SQL và giá trị đi riêng.** Ai đó ghi chú `'; drop table expense; --` thì PostgreSQL vẫn coi là chữ. Nối chuỗi bằng `+` thì đoạn đó có thể thành lệnh thật. Lỗ hổng ấy tên là **SQL injection**.

### Mật khẩu đang nằm ở đâu

Nguyên văn trong hai file, và sẽ theo Git lên GitHub cho ai xem được repo. Ở đây chấp nhận được vì cổng chỉ mở cho máy bạn, dữ liệu là đồ thử, và mật khẩu này không dùng nơi khác. Chương trình khác trên máy bạn vẫn vào được. Với database thật thì đừng: chặng 5 đưa mật khẩu ra khỏi code.

## Chỗ hay sai

**Quên bật database.** App vẫn khởi động, vì chưa ai cần kết nối. Request đầu tiên nhận 500, log ghi:

```text
java.net.ConnectException: Connection refused
```

**Sai mật khẩu.** Log ghi:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

So lại hai file. Sửa `compose.yaml` về sau không có tác dụng: PostgreSQL chỉ đọc mật khẩu ở đó khi tạo database lần đầu.

**Cổng đã có người dùng.** Docker báo `port is already allocated` hoặc `address already in use`. Đổi thành `"127.0.0.1:5433:5432"`, và dùng `5433` trong `application.properties`.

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
Lệnh đó bỏ chiếc hộp, còn dữ liệu nằm ở volume bên ngoài. Thêm `-v` mới xoá cả volume.
::::

## Khi phỏng vấn hỏi

:::interview[Connection pool là gì, vì sao cần nó?]{level=junior}
**Là một nhóm kết nối database mở sẵn để dùng lại, vì mở mới cho từng câu SQL rất tốn thời gian.**

Pool còn đặt trần số kết nối, để lúc đông database không quá tải. Spring Boot dùng HikariCP, mặc định tối đa 10.
:::
