---
title: Tạo bảng
goal: Tạo một bảng có kiểu dữ liệu và luật rõ ràng, để database tự từ chối dữ liệu sai.
minutes: 16
---

Code Java của bạn đã chặn số dư âm. Tháng sau có thêm một app điện thoại dùng chung dữ liệu, người viết app đó quên kiểm tra, và trong bảng xuất hiện một cái ví âm 200.000 đồng.

## Khai báo kiểu dữ liệu và ràng buộc trong CREATE TABLE

**Đặt luật ngay trong bảng thì mọi chương trình đều phải theo. Dòng nào vi phạm, PostgreSQL từ chối ghi.**

`CREATE TABLE` tạo bảng mới. Mỗi cột khai báo kiểu dữ liệu, rồi tới các ràng buộc (constraint), tức là luật mà giá trị phải theo:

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

| Viết | Nghĩa |
| --- | --- |
| `bigint`, `text`, `date` | Số nguyên lớn, chữ, một ngày |
| `GENERATED ALWAYS AS IDENTITY` | PostgreSQL tự sinh số tăng dần |
| `PRIMARY KEY` | Khoá chính: xác định đúng một dòng, không trùng và không trống |
| `NOT NULL` | Bắt buộc có giá trị. NULL là ô không có giá trị |
| `UNIQUE` | Không được trùng với dòng khác |
| `DEFAULT 0` | Không ghi thì được 0, như ví ngân hàng |
| `CHECK (balance >= 0)` | Điều kiện bạn tự đặt |

Bạn sẽ còn gặp `boolean` cho đúng hoặc sai, `numeric` cho số thập phân chính xác, và `timestamptz` cho một thời điểm có cả ngày lẫn giờ.

## Dùng bigint hoặc numeric cho cột tiền, tránh real

**Tiền không có phần lẻ thì dùng `bigint`, có phần lẻ thì dùng `numeric`. `real` chỉ giữ số gần đúng nên làm lệch tiền.**

Thử đổi 20.000.001 đồng sang `real` bằng `CAST`, phép đổi kiểu:

```sql run
SELECT CAST(20000001 AS real) AS balance;
```

```output
 balance
---------
   2e+07
```

`2e+07` là 20.000.000, mất một đồng mà không có lỗi nào được báo. `real` giống `double` của Java nhưng còn ít chữ số hơn.

Tiền đồng không có phần lẻ nên hợp với `bigint`. Kiểu nhỏ hơn là `integer` chỉ chứa tới khoảng 2,1 tỷ, giá một căn nhà đã có thể vượt.

## UNIQUE từ chối tên trùng và làm cột id bị nhảy số

**`UNIQUE` chặn tên trùng, nhưng lần ghi bị chặn vẫn dùng mất một số `id`. Vì thế đừng dùng `id` để đếm số ví.**

Thêm một ví nữa cùng tên "Tiền mặt":

```sql fails
INSERT INTO wallet (name, opened_on)
VALUES ('Tiền mặt', '2026-12-03');
```

```output
ERROR:  duplicate key value violates unique constraint "wallet_name_key"
DETAIL:  Key (name)=(Tiền mặt) already exists.
```

Giờ thêm một ví hợp lệ, rồi nhìn cột `id`:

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

Bảng không có số 3. Khi nhận một câu `INSERT`, PostgreSQL làm lần lượt:

1. Đổi giá trị sang kiểu của cột. Chữ `abc` không đổi được sang `bigint` thì dừng ở đây.
2. Điền `DEFAULT` và lấy số tiếp theo cho `id`.
3. Kiểm tra `NOT NULL` và `CHECK`.
4. Kiểm tra trùng cho `PRIMARY KEY` và `UNIQUE`, tra bằng chỉ mục (index, dữ liệu phụ giúp tìm nhanh một giá trị).

Ví trùng tên lấy số 3 ở bước 2 rồi mới bị chặn ở bước 4. PostgreSQL không lấy lại số đã cấp, vì làm vậy các câu lệnh đang thêm dòng sẽ phải chờ nhau.

## CHECK từ chối số dư âm từ mọi chương trình

**Kiểm tra ở Java để người dùng đọc được câu báo lỗi dễ hiểu. Ràng buộc trong bảng mới chặn được mọi chương trình.**

Giờ app điện thoại ở đầu bài gửi tới một ví âm:

```sql fails
INSERT INTO wallet (name, balance, opened_on)
VALUES ('Ví điện tử', -200000, '2026-12-04');
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (5, Ví điện tử, -200000, 2026-12-04).
```

`wallet_balance_check` là tên PostgreSQL tự đặt cho `CHECK` của cột `balance`. Nếu quên viết `CHECK`, ví âm này được ghi mà không có lỗi nào.

Chỉ kiểm tra ở Java cũng không chặn được trùng tên. Lan và An cùng tạo ví "Du lịch" một lúc: hai chương trình cùng hỏi database, cùng nhận câu trả lời là chưa có, rồi cùng thêm. Chỉ `UNIQUE` phát hiện được lần ghi thứ hai bị trùng.

## Tự làm

Thêm một nhóm hàng cho cửa hàng. Bảng ở đó dùng `integer` và không tự sinh số, bạn tự ghi `id`.

## Tự kiểm tra

::::deep[Bạn đổi `id` thành 1, 2, 3 cho liền mạch. Vì sao không nên?]
Nơi khác dùng `id` để chỉ tới dòng này. Đổi nó thì mọi chỗ đang giữ số cũ sẽ chỉ sai dòng. Khoảng trống giữa các số không gây hại gì.
::::

::::deep[Chuyện gì xảy ra nếu một câu INSERT vi phạm luật ở cột cuối cùng?]
Cả câu bị huỷ, không có dòng nào được thêm. Bạn không bao giờ thấy một dòng chỉ có nửa số cột.
::::

::::deep[Câu INSERT ghi rõ `balance` là NULL. `DEFAULT 0` có cứu được không?]
Không, câu đó bị từ chối. `DEFAULT` chỉ dùng khi bạn không nhắc tới cột, còn ở đây bạn đã nói rõ là để trống.
::::

## Khi phỏng vấn hỏi

:::interview[Đã kiểm tra dữ liệu ở Java, vì sao vẫn cần ràng buộc trong database?]{level=junior}
**Vì database là nơi duy nhất mọi lần ghi đều đi qua.**

Dữ liệu còn tới từ app khác và từ người gõ SQL sửa tay. Hai yêu cầu chạy cùng lúc cũng có thể cùng qua bước kiểm tra ở Java rồi cùng ghi trùng, chỉ `UNIQUE` chặn được. Kiểm tra ở Java để báo lỗi dễ hiểu, ràng buộc ở database để dữ liệu sai không vào được.
:::
