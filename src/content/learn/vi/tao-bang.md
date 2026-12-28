---
title: Tạo bảng
goal: Tạo một bảng có kiểu dữ liệu và luật rõ ràng, để database tự từ chối dữ liệu sai.
minutes: 16
---

Code Java của bạn đã chặn số dư âm. Tháng sau có thêm một app điện thoại dùng chung dữ liệu, người viết app đó quên kiểm tra, và trong bảng xuất hiện một cái ví âm 200.000 đồng. Phép kiểm tra viết trong chương trình này không có tác dụng với chương trình kia.

Muốn mọi chương trình đều phải theo thì luật phải nằm ở nơi mọi lần ghi đều đi qua, tức là ngay trong bảng.

## Khai báo kiểu dữ liệu và ràng buộc trong CREATE TABLE

`CREATE TABLE` tạo một bảng mới. Dưới đây là bảng ví tiền, kèm hai câu `INSERT` để thêm hai ví:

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

Mỗi cột khai báo kiểu dữ liệu (data type), rồi tới các ràng buộc (constraint), tức là luật mà giá trị phải theo. Dòng nào vi phạm thì PostgreSQL từ chối ghi.

Cột `id` có kiểu `bigint`, tức là số nguyên lớn. `GENERATED ALWAYS AS IDENTITY` bảo PostgreSQL tự sinh số tăng dần, nên bạn không ghi `id` mà ví nào cũng có. `PRIMARY KEY` đặt cột này làm khoá chính: giá trị xác định đúng một dòng, không trùng và không trống.

`name` là chữ (`text`). `NOT NULL` nghĩa là bắt buộc có giá trị, vì NULL là cách SQL ghi một ô không có giá trị. `UNIQUE` nghĩa là không được trùng với ví khác.

`balance` có `DEFAULT 0`, nên ví ngân hàng không ghi số dư thì được 0. `CHECK (balance >= 0)` là điều kiện bạn tự đặt, dòng nào không thoả thì bị từ chối. Cuối cùng, `opened_on` là một ngày, kiểu `date`.

Bạn sẽ còn gặp `boolean` cho giá trị đúng hoặc sai, `numeric` cho số thập phân chính xác, và `timestamptz` cho một thời điểm có cả ngày lẫn giờ.

## Dùng bigint hoặc numeric cho cột tiền, tránh real

Ở trên tiền là `bigint`, đếm bằng đồng. Tiền đồng không có phần lẻ, và số nguyên cộng trừ luôn chính xác. Kiểu số nguyên nhỏ hơn là `integer` chỉ chứa được tới khoảng 2,1 tỷ, giá một căn nhà đã có thể vượt.

`real` là kiểu số có phần thập phân. Thử đổi 20.000.001 đồng sang kiểu đó bằng `CAST`, phép đổi kiểu:

```sql run
SELECT CAST(20000001 AS real) AS balance;
```

```output
 balance
---------
   2e+07
```

`2e+07` là 20.000.000. Mất một đồng mà không có lỗi nào được báo. `real` chỉ giữ số gần đúng, như `double` của Java nhưng còn ít chữ số hơn. Tiền có phần lẻ thì dùng `numeric`.

## UNIQUE từ chối tên trùng và làm cột id bị nhảy số

Bảng đã có ví "Tiền mặt". Thêm một ví nữa cùng tên:

```sql fails
INSERT INTO wallet (name, opened_on)
VALUES ('Tiền mặt', '2026-12-03');
```

```output
ERROR:  duplicate key value violates unique constraint "wallet_name_key"
DETAIL:  Key (name)=(Tiền mặt) already exists.
```

PostgreSQL từ chối vì tên đã có. Giờ thêm một ví hợp lệ, rồi nhìn cột `id`:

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

Ví mới mang số 4, bảng không có số 3. Lý do nằm ở các bước PostgreSQL làm khi nhận một câu `INSERT`:

1. Đổi giá trị sang kiểu của cột. Chữ `abc` không đổi được sang `bigint` thì dừng ở đây.
2. Điền `DEFAULT` và lấy số tiếp theo cho `id`.
3. Kiểm tra `NOT NULL` và `CHECK`.
4. Kiểm tra trùng cho `PRIMARY KEY` và `UNIQUE`, tra bằng chỉ mục (index, dữ liệu phụ giúp tìm nhanh một giá trị) nên không phải dò cả bảng.

Ví trùng tên lấy số 3 ở bước 2 rồi mới bị chặn ở bước 4. Bảng giữ nguyên, nhưng PostgreSQL không lấy lại số đã cấp, vì làm vậy các câu lệnh đang thêm dòng sẽ phải chờ nhau. Vì thế đừng dùng `id` để đếm số ví.

## CHECK từ chối số dư âm từ mọi chương trình

Giờ app điện thoại ở đầu bài gửi tới một ví âm:

```sql fails
INSERT INTO wallet (name, balance, opened_on)
VALUES ('Ví điện tử', -200000, '2026-12-04');
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (5, Ví điện tử, -200000, 2026-12-04).
```

`wallet_balance_check` là tên PostgreSQL tự đặt cho ràng buộc `CHECK` của cột `balance`. Nếu quên viết `CHECK`, ví âm này được ghi vào bảng mà không có lỗi nào. Tương tự, quên `NOT NULL` thì cột được phép trống.

Java vẫn nên kiểm tra trước để báo cho người dùng một câu dễ hiểu, nhưng như vậy chưa đủ. Ví dụ Lan và An cùng tạo ví "Du lịch" một lúc: hai chương trình cùng hỏi database đã có tên này chưa, cùng nhận câu trả lời là chưa, rồi cùng thêm. Code Java hai bên đều không sai, chỉ ràng buộc `UNIQUE` trong bảng mới phát hiện được lần ghi thứ hai bị trùng.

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
