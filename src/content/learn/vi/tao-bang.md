---
title: Tạo bảng
goal: Tạo một bảng có kiểu dữ liệu và luật rõ ràng, để database tự từ chối dữ liệu sai.
minutes: 16
---

Code Java của bạn đã chặn số dư âm. Tháng sau có thêm một app điện thoại dùng chung dữ liệu, người viết app đó quên kiểm tra, và trong bảng xuất hiện một cái ví âm 200.000 đồng. Luật nằm trong chương trình này thì chương trình kia không biết.

Muốn ai cũng phải theo thì luật phải nằm ở chỗ ai cũng đi qua, tức là ngay trong bảng.

## Khai luật lúc tạo bảng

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

Mỗi cột khai kiểu dữ liệu (data type), rồi tới các ràng buộc (constraint), tức là luật mà giá trị phải theo. Nó giống tờ đơn có ô bắt buộc và ô chỉ được điền số: điền sai thì bị trả lại, bất kể ai nộp.

Cột `id` là số nguyên lớn, và `GENERATED ALWAYS AS IDENTITY` bảo PostgreSQL tự phát số tăng dần, nên bạn không ghi `id` mà ví nào cũng có. `PRIMARY KEY` biến nó thành khoá chính: giá trị nhận ra đúng một dòng, không trùng và không trống.

`name` là chữ (`text`). `NOT NULL` nghĩa là bắt buộc có, vì NULL là tên gọi của một ô trống. `UNIQUE` nghĩa là không được trùng với ví khác.

`balance` có `DEFAULT 0`, nên ví ngân hàng không ghi số dư thì được 0. `CHECK (balance >= 0)` là điều kiện bạn tự đặt, sai là bị từ chối. Cuối cùng, `opened_on` là một ngày, kiểu `date`.

Bạn sẽ còn gặp `boolean` cho đúng sai, `numeric` cho số thập phân chính xác, và `timestamptz` cho một thời điểm có cả ngày lẫn giờ.

## Tiền thì dùng kiểu nào

Ở trên tiền là `bigint`, đếm bằng đồng. Tiền đồng không có phần lẻ, và số nguyên cộng trừ luôn đúng. `integer` chỉ tới khoảng 2,1 tỷ, một căn nhà đã có thể vượt.

Còn `real`, kiểu số có phần thập phân? Cất thử 20.000.001 đồng vào đó. `CAST` là phép đổi kiểu:

```sql run
SELECT CAST(20000001 AS real) AS balance;
```

```output
 balance
---------
   2e+07
```

`2e+07` là 20.000.000. Mất một đồng mà không có lỗi nào được báo. `real` chỉ giữ số gần đúng, như `double` của Java nhưng còn ít chữ số hơn. Tiền có phần lẻ thì dùng `numeric`.

## Nộp một ví trùng tên

Bảng đã có ví "Tiền mặt". Thêm một ví nữa cùng tên:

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

Ví mới mang số 4. Số 3 đi đâu? Nhận một câu `INSERT`, PostgreSQL làm lần lượt:

1. Đổi giá trị sang kiểu của cột. Chữ `abc` không đổi được sang `bigint` thì dừng ở đây.
2. Điền `DEFAULT` và lấy số tiếp theo cho `id`.
3. Kiểm tra `NOT NULL` và `CHECK`.
4. Kiểm tra trùng cho `PRIMARY KEY` và `UNIQUE`, tra bằng mục lục riêng nên không phải dò cả bảng.

Ví trùng tên lấy số 3 ở bước 2 rồi mới bị chặn ở bước 4. Bảng giữ nguyên, nhưng số đã phát thì không lấy lại, vì làm vậy mọi người đang thêm dòng sẽ phải chờ nhau. Vì thế đừng dùng `id` để đếm xem có bao nhiêu ví.

## Cái ví âm ở đầu bài

Giờ app điện thoại kia gửi tới một ví âm:

```sql fails
INSERT INTO wallet (name, balance, opened_on)
VALUES ('Ví điện tử', -200000, '2026-12-04');
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (5, Ví điện tử, -200000, 2026-12-04).
```

`wallet_balance_check` là tên PostgreSQL tự đặt cho luật của cột `balance`. Quên viết `CHECK` thì câu này chạy êm, cũng như quên `NOT NULL` thì cột được phép trống.

Java vẫn nên kiểm tra trước để báo cho người dùng một câu dễ hiểu, chỉ là đừng dựa hết vào nó. Lan và An cùng tạo ví "Du lịch" một lúc: hai chương trình cùng hỏi "có tên này chưa", cùng nghe "chưa", rồi cùng thêm. Java hai bên đều không sai, chỉ `UNIQUE` trong bảng mới thấy cả hai lần ghi.

## Tự làm

Thêm một nhóm hàng cho cửa hàng. Bảng ở đó dùng `integer` và không tự phát số, nên bạn tự ghi `id`.

## Tự kiểm tra

::::deep[Bạn đổi `id` thành 1, 2, 3 cho liền mạch. Vì sao không nên?]
`id` là thứ nơi khác dùng để chỉ tới dòng này. Đổi nó thì mọi chỗ đang giữ số cũ sẽ chỉ sai. Khoảng trống giữa các số không gây hại gì.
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
