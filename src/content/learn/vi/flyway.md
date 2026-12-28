---
title: "Flyway: đánh số thay đổi của database"
goal: Để app tự tạo và sửa bảng theo các file SQL có đánh số, nằm chung với code.
minutes: 25
---

Bạn đã tạo bảng `expense` bằng cách dán SQL vào `psql`. Một người bạn tải project về, chạy app và gặp `relation "expense" does not exist`. Tuần sau bạn thêm một cột trên máy mình rồi quên thêm trên server. Code nằm trong Git, còn hình dạng của database chỉ nằm trong trí nhớ của bạn.

## Nói dễ hiểu

**Flyway** là thư viện chạy các file SQL theo số thứ tự, mỗi file đúng một lần. Mỗi file như vậy gọi là một **migration**: một bước thay đổi database.

Nó giống sổ tiêm chủng. Sổ ghi bạn đã tiêm mũi nào, tới nơi nào người ta cũng chỉ tiêm mũi còn thiếu. Ở đây, cuốn sổ là một bảng nằm ngay trong database.

## Viết thử

**Bước 1.** Thêm vào `pom.xml`, rồi bấm Sync. Thư viện đầu là Flyway cho Spring Boot, thư viện sau giúp Flyway hiểu PostgreSQL.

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

**Bước 2.** Trong `src/main/resources`, tạo thư mục `db`, bên trong là `migration`. Tạo file `V1__create_expense.sql` ở đó:

```sql file="src/main/resources/db/migration/V1__create_expense.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

Xoá `table.sql`, vì từ giờ file này thay nó. Tên file có quy tắc:

| Phần | Nghĩa |
| --- | --- |
| `V1` | Số thứ tự |
| `__` | **Hai** dấu gạch dưới, ngăn số với phần mô tả |
| `create_expense` | Mô tả cho người đọc |

**Bước 3.** Chạy app. Nó không khởi động được:

```text
Found non-empty schema(s) "public" but no schema history table.
```

`schema` là ngăn chứa các bảng, ngăn mặc định tên `public`. Flyway thấy ngăn này đã có bảng mà không có sổ. Nó không biết bảng đó từ đâu ra nên dừng lại, không đoán.

Dữ liệu của bạn là đồ thử, nên xoá hết làm lại là gọn nhất. `-v` xoá luôn dữ liệu, đừng gõ nó với database có dữ liệu thật.

```bash
docker compose down -v
docker compose up -d --wait
```

Không dùng Docker thì chạy `drop table expense;` trong `psql`.

**Bước 4.** Chạy lại app. Trong log có:

```text
Migrating schema "public" to version "1 - create expense"
Successfully applied 1 migration to schema "public", now at version v1
```

## Bên trong máy

Flyway chạy **lúc app khởi động**, trước khi app nhận request đầu tiên:

```mermaid
flowchart TD
    A["App khởi động"] --> B["Đọc sổ flyway_schema_history"]
    B --> C{"File đã chạy có bị sửa không?"}
    C -->|"có"| X["Dừng, báo lỗi"]
    C -->|"không"| D["Chạy file còn thiếu, theo số"]
    D --> E["Ghi vào sổ"]
    E --> F["App nhận request"]
```

Mở `psql` như bài trước và xem cuốn sổ:

```sql
select version, description, success from flyway_schema_history;
```

```text
 version |  description   | success
---------+----------------+---------
 1       | create expense | t
```

Sổ còn giữ `checksum`: một con số tính ra từ nội dung file. Sửa nội dung thì con số khác đi, và Flyway phát hiện được. Bật app lần nữa, log ghi `Schema "public" is up to date. No migration necessary.`

Mỗi file chạy trong một transaction. PostgreSQL cho rút lại cả `create table`, nên file hỏng giữa chừng thì không để lại nửa cái bảng nào.

## Chỗ hay sai

**Sửa một file đã chạy.** Bạn thấy 200 ký tự hơi ngắn nên mở `V1` ra đổi thành 500. App không khởi động nữa:

```text
Migration checksum mismatch for migration version 1
-> Applied to database : 813486473
-> Resolved locally    : 1995812414
```

Lỗi này bảo vệ bạn. Nếu Flyway bỏ qua, database cũ vẫn là 200 còn máy cài mới là 500, và không ai biết. Trả `V1` về như cũ, rồi viết thay đổi vào file có số kế tiếp.

**Thiếu một dấu gạch dưới.** File tên `V2_add_place.sql` không bị coi là lỗi. Flyway bỏ qua nó, app vẫn chạy, còn cột thì không có. Thấy cột bị thiếu, hãy nhìn tên file trước.

## Tự làm

Thử thêm một cột, rồi dọn đi vì bài sau không dùng tới nó.

1. Tạo `V2__add_place.sql` cạnh `V1`:

```sql file="src/main/resources/db/migration/V2__add_place.sql"
alter table expense add column place varchar(100);
```

2. Chạy app. Log phải có `now at version v2`.
3. Trong `psql`, gõ `\d expense` để xem các cột. `place` nằm ở cuối.
4. Đổi 100 thành 200 trong `V2`, chạy lại và đọc lỗi.
5. Xoá file `V2`. Nếu chạy app bằng `./mvnw` thì gõ thêm `./mvnw clean`, vì Maven còn giữ bản chép của `V2` trong `target` và Flyway sẽ chạy nó. Xoá database bằng hai lệnh ở bước 3 phía trên. Không dùng Docker thì chạy `drop table expense, flyway_schema_history;`.
6. Chạy app và xem sổ lần cuối.

Bạn đã đúng khi bước 4 báo `checksum mismatch for migration version 2`, và ở bước 6 cuốn sổ chỉ có một dòng, version 1.

## Tự kiểm tra

::::deep[Bạn của bạn tải project về, database còn trống. Chuyện gì xảy ra khi chạy app?]
Flyway không thấy sổ nên tạo sổ, rồi chạy từ `V1` tới file cuối. Database của người đó có hình dạng giống hệt của bạn.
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

Flyway ghi các file đã chạy vào một bảng, nên máy bạn, máy đồng nghiệp và server đều tự chạy phần còn thiếu. File đã chạy thì không sửa nữa, cần đổi thì viết file mới. Nó không tự lùi lại: muốn bỏ một thay đổi, bạn viết thêm một migration.
:::
