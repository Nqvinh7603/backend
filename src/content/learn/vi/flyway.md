---
title: "Flyway: đánh số thay đổi của database"
goal: Để app tự tạo và sửa bảng theo các file SQL có đánh số, nằm chung với code.
minutes: 25
---

An tải project của bạn về, chạy app và gặp `relation "expense" does not exist`, nghĩa là không có bảng `expense`. Bảng này chỉ có trên máy bạn, vì chính bạn đã dán SQL vào `psql`.

## Thêm Flyway và viết file migration đầu tiên

**Flyway chạy các file SQL theo số thứ tự, mỗi file đúng một lần, nên An chỉ cần tải code về và chạy app.**

Thêm hai thư viện vào `pom.xml` rồi bấm Sync. Thư viện thứ hai giúp Flyway làm việc với PostgreSQL:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-flyway</artifactId>
        </dependency>
        <dependency>
            <groupId>org.flywaydb</groupId>
            <artifactId>flyway-database-postgresql</artifactId>
        </dependency>
```

Trong `src/main/resources`, tạo thư mục `db`, bên trong là `migration`, rồi tạo file `V1__create_expense.sql`:

```sql file="src/main/resources/db/migration/V1__create_expense.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

Mỗi file như vậy gọi là một migration, một bước thay đổi database. Tên file gồm `V` và số thứ tự, hai dấu gạch dưới, rồi phần mô tả. Thiếu một dấu gạch, như `V2_add_place.sql`, thì Flyway bỏ qua file mà không báo gì, app vẫn chạy nhưng thiếu cột mới.

Xoá `table.sql`, vì từ giờ file này thay nó. Chạy app:

```text
Found non-empty schema(s) "public" but no schema history table.
```

App không khởi động được. `schema` là nhóm chứa các bảng, nhóm mặc định tên `public`. Flyway thấy đã có bảng mà không có bảng lịch sử của nó, nên không biết file nào đã chạy.

Dữ liệu chỉ để tập nên xoá hết rồi tạo lại. `-v` xoá luôn dữ liệu, đừng gõ nó với database thật (không dùng Docker thì chạy `drop table expense;` trong `psql`):

```bash
docker compose down -v
docker compose up -d --wait
```

Chạy lại app, lần này log có:

```text
Migrating schema "public" to version "1 - create expense"
Successfully applied 1 migration to schema "public", now at version v1
```

## Bảng flyway_schema_history ghi migration đã chạy

**Flyway ghi file đã chạy vào bảng `flyway_schema_history`, nên mỗi lần khởi động nó chỉ chạy những file còn thiếu.**

```sql
select version, description, success from flyway_schema_history;
```

```text
 version |  description   | success
---------+----------------+---------
 1       | create expense | t
```

Chữ `t` (true) nghĩa là file đã chạy thành công. "Sổ" trong hình là bảng này:

```mermaid
flowchart TD
    A["App khởi động"] --> B["Đọc sổ flyway_schema_history"]
    B --> C{"File đã chạy có bị sửa không?"}
    C -->|"có"| X["Dừng, báo lỗi"]
    C -->|"không"| D["Chạy file còn thiếu, theo số"]
    D --> E["Ghi vào sổ"]
    E --> F["App nhận request"]
```

Mỗi file chạy trong một transaction: hoặc mọi lệnh có hiệu lực, hoặc không lệnh nào. PostgreSQL huỷ được cả `create table`, nên file lỗi giữa chừng không để lại bảng tạo dở.

## Sửa migration đã chạy gây lỗi checksum mismatch

**Migration đã chạy thì không sửa nữa. Trả nó về như cũ, rồi viết thay đổi vào file có số kế tiếp.**

Bạn thấy ghi chú 200 ký tự hơi ngắn, nên mở `V1` đổi thành 500. App không khởi động nữa:

```text
Migration checksum mismatch for migration version 1
-> Applied to database : 813486473
-> Resolved locally    : 1995812414
```

`checksum` là con số tính ra từ nội dung file, được giữ trong bảng lịch sử. Nếu Flyway cho qua, database cũ vẫn giới hạn 200 ký tự còn database mới là 500, và không ai biết.

Nhược điểm là sau vài năm có thể có cả trăm file. Muốn biết bảng đang có những cột nào thì xem thẳng trong database.

## Tự làm

Thử thêm một cột, rồi xoá đi vì bài sau không dùng.

1. Tạo `V2__add_place.sql` cạnh `V1`:

```sql file="src/main/resources/db/migration/V2__add_place.sql"
alter table expense add column place varchar(100);
```

2. Chạy app. Log phải có `now at version v2`.
3. Trong `psql`, gõ `\d expense` để xem các cột. `place` nằm ở cuối.
4. Đổi 100 thành 200 trong `V2`, chạy lại và đọc lỗi.
5. Xoá file `V2`. Nếu chạy app bằng `./mvnw` thì gõ thêm `./mvnw clean`, vì Maven còn giữ bản chép của `V2` trong `target` và Flyway sẽ chạy nó. Xoá database bằng hai lệnh `docker compose` ở trên. Không dùng Docker thì chạy `drop table expense, flyway_schema_history;`.
6. Chạy app và xem bảng `flyway_schema_history` lần cuối.

Bạn đã làm đúng khi bước 4 báo `checksum mismatch for migration version 2`, và ở bước 6 bảng lịch sử chỉ có một dòng, version 1.

## Tự kiểm tra

::::deep[Bạn của bạn tải project về, database còn trống. Chuyện gì xảy ra khi chạy app?]
Flyway không thấy bảng lịch sử nên tạo bảng đó, rồi chạy từ `V1` tới file cuối. Database của người đó có các bảng và cột giống hệt của bạn.
::::

::::deep[Vì sao thêm một cột phải viết `V2`, không sửa `create table` trong `V1`?]
Database đang chạy đã có bảng, nên `V1` không chạy lại ở đó. Chỉ câu `alter table` trong file mới mới thêm được cột mà vẫn giữ các dòng đang có.
::::

::::deep[Hai người ở hai nhánh Git cùng tạo `V2`. Chuyện gì xảy ra khi merge?]
Git không báo xung đột nếu hai file khác tên. Nhưng Flyway thấy hai file cùng số nên từ chối khởi động. Một người phải đổi sang số kế tiếp.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao dùng công cụ migration như Flyway thay vì sửa database bằng tay?]{level=junior}
**Để mọi database đi qua cùng những thay đổi, cùng thứ tự, và các thay đổi đó được lưu và review cùng code.**

Flyway ghi các file đã chạy vào một bảng, nên máy bạn, máy đồng nghiệp và server đều tự chạy phần còn thiếu. File đã chạy thì không sửa nữa. Cần đổi hay muốn bỏ một thay đổi thì viết thêm file mới.
:::
