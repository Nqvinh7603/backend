---
title: Tạo bảng
goal: Tạo một bảng có kiểu dữ liệu và luật rõ ràng, để database tự từ chối dữ liệu sai.
minutes: 16
---

Code Java của bạn đã kiểm tra số dư không được âm. Tháng sau có thêm một app điện thoại cùng dùng dữ liệu đó, và người viết quên kiểm tra. Thế là trong bảng có ví âm 200.000 đồng. Luật chỉ nằm ở một chương trình thì chương trình khác không biết.

## Nói dễ hiểu

`CREATE TABLE` tạo một bảng mới. Với mỗi cột, bạn khai báo hai thứ: **kiểu dữ liệu** (data type) và **ràng buộc** (constraint), tức là luật mà giá trị phải theo.

Bảng giống tờ đơn có ô bắt buộc và ô số. Người nhận đơn trả lại ngay nếu bạn bỏ trống ô bắt buộc. Database cũng trả lại như vậy, bất kể đơn do ai nộp.

## Viết thử

Tạo bảng ví tiền, thêm hai ví bằng câu `INSERT` rồi xem lại:

```sql run
CREATE TABLE wallet (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name      text   NOT NULL UNIQUE,
    balance   bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
    opened_on date   NOT NULL
);

INSERT INTO wallet (name, balance, opened_on)
VALUES ('Tiền mặt', 500000, '2026-12-01');

INSERT INTO wallet (name, opened_on)
VALUES ('Ngân hàng', '2026-12-02');

SELECT * FROM wallet ORDER BY id;
```

```output
CREATE TABLE
INSERT 0 1
INSERT 0 1
 id |   name    | balance | opened_on
----+-----------+---------+------------
  1 | Tiền mặt  |  500000 | 2026-12-01
  2 | Ngân hàng |       0 | 2026-12-02
```

Bạn không ghi `id` mà nó vẫn có. Ví thứ hai không ghi `balance` nên được 0.

| Phần | Nghĩa |
| --- | --- |
| `bigint`, `text`, `date` | Số nguyên lớn, chữ, ngày. Còn có `boolean`, `numeric` (số thập phân chính xác), `timestamptz` (thời điểm). |
| `PRIMARY KEY` | **Khoá chính**: giá trị nhận ra đúng một dòng. Không trùng, không trống. |
| `GENERATED ALWAYS AS IDENTITY` | PostgreSQL tự phát số tăng dần. |
| `NOT NULL` | Bắt buộc có giá trị. NULL là tên gọi của ô trống. |
| `UNIQUE` | Không trùng với dòng khác. |
| `DEFAULT 0` | Không ghi thì lấy 0. |
| `CHECK (…)` | Điều kiện bạn tự đặt, sai là từ chối. |

Tiền ghi bằng `bigint` đếm số đồng: tiền đồng không dùng phần lẻ, và số nguyên cộng trừ luôn đúng. `integer` chỉ tới khoảng 2,1 tỷ, nhiều căn nhà đã vượt.

## Bên trong máy

Khi nhận một câu `INSERT`, PostgreSQL đi qua từng chốt:

1. Đổi giá trị sang kiểu của cột. Chữ `abc` không đổi được sang `bigint` thì dừng.
2. Điền `DEFAULT` và lấy số tiếp theo cho `id`.
3. Kiểm tra `NOT NULL` và `CHECK`.
4. Kiểm tra trùng cho `PRIMARY KEY` và `UNIQUE`. Mỗi luật này có một mục lục riêng, nên máy không phải dò cả bảng.

Vướng ở đâu thì cả câu lệnh bị huỷ, bảng giữ nguyên như chưa có gì. Thử thêm một ví trùng tên:

```sql fails
INSERT INTO wallet (name, opened_on)
VALUES ('Tiền mặt', '2026-12-03');
```

```output
ERROR:  duplicate key value violates unique constraint "wallet_name_key"
DETAIL:  Key (name)=(Tiền mặt) already exists.
```

Giờ thêm một ví hợp lệ và nhìn `id`:

```sql run
INSERT INTO wallet (name, opened_on)
VALUES ('Tiết kiệm', '2026-12-03');

SELECT id, name FROM wallet ORDER BY id;
```

```output
INSERT 0 1
 id |   name
----+-----------
  1 | Tiền mặt
  2 | Ngân hàng
  4 | Tiết kiệm
```

Ví mới mang số 4, không phải 3. Số 3 đã phát ở bước 2 cho câu bị từ chối và không lấy lại. Nếu phải trả số về, mọi người đang thêm dòng sẽ phải đứng chờ nhau. Vì vậy `id` chỉ để nhận ra dòng, đừng dùng nó để đếm.

Java đã kiểm tra rồi thì sao vẫn cần luật ở đây? Giả sử hai người cùng tạo ví "Du lịch" một lúc. Hai chương trình cùng hỏi "đã có tên này chưa", cùng nhận câu trả lời "chưa", rồi cùng thêm. Java ở mỗi bên đều không sai. Chỉ nơi mọi lần ghi đều đi qua mới thấy được cả hai.

## Chỗ hay sai

**Quên `NOT NULL` hoặc `CHECK`.** Cột không khai gì thì được phép trống. Có luật thì dữ liệu sai bị chặn ngay:

```sql fails
INSERT INTO wallet (name, balance, opened_on)
VALUES ('Ví điện tử', -200000, '2026-12-04');
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (5, Ví điện tử, -200000, 2026-12-04).
```

`wallet_balance_check` là tên PostgreSQL tự đặt cho luật của cột `balance`. Đọc tên là biết luật nào bị phạm.

**Lưu tiền bằng `real`.** `real` là số gần đúng như `double` của Java, nhưng còn giữ được ít chữ số hơn:

```sql run
SELECT CAST(20000001 AS real) AS balance;
```

```output
 balance
---------
   2e+07
```

`CAST` đổi kiểu của một giá trị. `2e+07` nghĩa là 20.000.000: một đồng đã mất, và không có lỗi nào được báo. Tiền dùng `bigint`, hoặc `numeric` nếu có phần lẻ.

## Tự làm

Thêm một nhóm hàng cho cửa hàng. Bảng ở đó dùng `integer` và không tự phát số, nên bạn tự ghi `id`.

## Tự kiểm tra

::::deep[Bạn đổi `id` thành 1, 2, 3 cho liền mạch. Vì sao không nên?]
`id` là thứ nơi khác dùng để chỉ tới dòng này. Đổi nó thì mọi chỗ đang giữ số cũ sẽ chỉ sai. Khoảng trống giữa các số không gây hại gì.
::::

::::deep[Chuyện gì xảy ra nếu một câu INSERT vi phạm luật ở cột cuối cùng?]
Cả câu bị huỷ, không có dòng nào được thêm. Bạn không bao giờ thấy một dòng chỉ có nửa số cột.
::::

::::deep[Đã có `UNIQUE` trong database thì Java còn cần kiểm tra trùng tên không?]
Nên có, để báo cho người dùng bằng lời dễ hiểu trước khi ghi. Nhưng `UNIQUE` mới là chốt cuối, vì nó thấy cả những lần ghi cùng lúc.
::::

## Khi phỏng vấn hỏi

:::interview[Đã kiểm tra dữ liệu ở Java, vì sao vẫn cần ràng buộc trong database?]{level=junior}
**Vì database là nơi duy nhất mọi lần ghi đều đi qua.**

Dữ liệu còn tới từ app khác và từ người gõ SQL sửa tay. Hai yêu cầu chạy cùng lúc cũng có thể cùng qua bước kiểm tra ở Java rồi cùng ghi trùng, chỉ `UNIQUE` chặn được. Kiểm tra ở Java để báo lỗi dễ hiểu, ràng buộc ở database để dữ liệu sai không vào được.
:::
