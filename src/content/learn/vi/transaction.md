---
title: Transaction
goal: Gộp nhiều câu lệnh thành một việc, xong hết hoặc không có gì xảy ra.
minutes: 17
---

Bạn chuyển 200.000 đồng từ ví tiền mặt sang tài khoản ngân hàng. Với database đó là hai câu `UPDATE`, trừ một bên rồi cộng bên kia. Câu đầu vừa chạy xong thì cúp điện. Bật máy lên, ví tiền mặt đã mất 200.000 mà ngân hàng chưa nhận được đồng nào.

Bạn cần yêu cầu database coi hai câu này là một việc: hoặc cả hai cùng xong, hoặc không câu nào có tác dụng.

## Gộp nhiều câu lệnh bằng BEGIN và COMMIT

Tạo hai ví rồi chuyển tiền:

```sql run
CREATE TABLE wallet (
    id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name    text   NOT NULL UNIQUE,
    balance bigint NOT NULL CHECK (balance >= 0)
);
INSERT INTO wallet (name, balance)
VALUES ('Tiền mặt', 500000), ('Ngân hàng', 1000000);

BEGIN;
UPDATE wallet SET balance = balance - 200000 WHERE id = 1;
UPDATE wallet SET balance = balance + 200000 WHERE id = 2;
COMMIT;

SELECT * FROM wallet ORDER BY id;
```

```output
CREATE TABLE
INSERT 0 2
BEGIN
UPDATE 1
UPDATE 1
COMMIT
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |  300000
  2 | Ngân hàng | 1200000
```

Nhóm câu lệnh nằm giữa `BEGIN` và `COMMIT` gọi là một transaction, tiếng Việt là giao dịch. `BEGIN` bắt đầu transaction, `COMMIT` lưu hẳn các thay đổi. Những câu ở giữa hoặc xong hết, hoặc coi như chưa từng chạy.

Nếu không viết `BEGIN` thì mỗi câu lệnh là một transaction riêng, chạy xong câu nào thì `COMMIT` luôn câu đó. Vì vậy lúc cúp điện ở trên, câu trừ tiền đã được lưu, còn câu cộng tiền chưa chạy.

## Huỷ thay đổi bằng ROLLBACK

Khi chưa `COMMIT`, bạn có thể huỷ mọi thay đổi trong transaction bằng `ROLLBACK`. Thử một câu `UPDATE` quên viết `WHERE`:

```sql run
BEGIN;
UPDATE wallet SET balance = 0;
SELECT * FROM wallet ORDER BY id;
ROLLBACK;

SELECT * FROM wallet ORDER BY id;
```

```output
BEGIN
UPDATE 2
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |       0
  2 | Ngân hàng |       0

ROLLBACK
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |  300000
  2 | Ngân hàng | 1200000
```

Sau `UPDATE` hai ví về 0, sau `ROLLBACK` số dư trở lại như cũ. Vì vậy khi phải sửa dữ liệu quan trọng bằng tay, nhiều người có thói quen gõ `BEGIN` trước, sửa, chạy `SELECT` để kiểm tra, thấy đúng mới `COMMIT`.

## Một câu lệnh lỗi làm cả transaction bị huỷ

Giờ chuyển 600.000 trong khi ví chỉ còn 300.000. Mình cố ý cộng trước, trừ sau:

```sql fails
BEGIN;
UPDATE wallet SET balance = balance + 600000 WHERE id = 2;
UPDATE wallet SET balance = balance - 600000 WHERE id = 1;
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (1, Tiền mặt, -300000).
```

Câu cộng đã chạy, câu trừ bị chặn vì số dư không được âm. Vậy ngân hàng có được cộng 600.000 không? Đọc thử bảng:

```sql fails
SELECT * FROM wallet;
```

```output
ERROR:  current transaction is aborted, commands ignored until end of transaction block
```

Câu `SELECT` cũng bị từ chối. Khi một câu trong transaction bị lỗi, PostgreSQL từ chối mọi câu sau đó cho tới khi bạn kết thúc transaction. Dù bạn gõ `COMMIT`, nó vẫn làm `ROLLBACK`:

```sql run
COMMIT;
SELECT * FROM wallet ORDER BY id;
```

```output
ROLLBACK
 id |   name    | balance
----+-----------+---------
  1 | Tiền mặt  |  300000
  2 | Ngân hàng | 1200000
```

600.000 đã cộng cho ngân hàng cũng bị huỷ, số dư trở lại như trước.

## Write-ahead log giữ dữ liệu đã COMMIT khi mất điện

Mất điện thì mọi thứ trong bộ nhớ (RAM) đều mất. Khi bật máy lại, PostgreSQL vẫn phải biết transaction nào đã `COMMIT`.

Nó dùng một nhật ký trên đĩa, tên là write-ahead log (WAL). Thay đổi nào cũng được ghi vào nhật ký trước, rồi mới ghi vào file dữ liệu. `COMMIT` chỉ báo xong khi bản ghi "đã commit" đã nằm trên đĩa. Lúc bật lại, PostgreSQL đọc nhật ký và làm lại những thay đổi đã commit mà chưa kịp ghi vào file dữ liệu. Transaction nào không có bản ghi "đã commit" thì bị bỏ.

## UPDATE khoá dòng khi hai transaction cùng sửa một ví

Ví tiền mặt còn 300.000. An và Bình cùng muốn lấy 200.000, cùng lúc. Cả hai chạy câu này trong transaction của mình:

```sql
UPDATE wallet SET balance = balance - 200000
WHERE id = 1 AND balance >= 200000;
```

An nhanh hơn một chút. Từ lúc `UPDATE` của An chạy, dòng số 1 bị khoá (lock) cho tới khi An `COMMIT`. Câu của Bình phải chờ. An `COMMIT` xong thì câu của Bình chạy tiếp, và PostgreSQL kiểm tra lại điều kiện trên số dư mới là 100.000. Không đủ, nên Bình nhận `UPDATE 0`, tức là không có dòng nào được sửa.

Câu `SELECT` bình thường thì không phải chờ. Khi An chưa `COMMIT`, người đọc vẫn thấy số dư cũ.

Giả sử chương trình Java của An và Bình đọc số dư, tự tính, rồi ghi `SET balance = 100000`. Cả hai cùng đọc được 300.000 và cùng ghi 100.000. Hai người lấy ra 400.000 mà ví chỉ giảm 200.000. Lỗi này gọi là lost update. Chỉ thêm `BEGIN` và `COMMIT` thì vẫn sai, vì con số đã tính từ dữ liệu cũ. Hãy để database tự trừ như câu trên.

Transaction còn mở thì khoá còn giữ và người khác còn phải chờ, nên hãy giữ transaction thật ngắn. Việc lâu như gửi email hay chờ người dùng bấm nút thì làm trước `BEGIN` hoặc sau `COMMIT`.

## Tự làm

1. Mở một bài bất kỳ ở [Luyện SQL](https://steelreed.com/practice/sql/), dán phần tạo hai ví ở trên vào, thêm một dòng `COMMIT;` ngay sau. Trang này gửi cả đoạn trong một lần, thiếu dòng đó thì `ROLLBACK` ở bước 3 bỏ luôn cả bảng.
2. Viết transaction chuyển 100.000 đồng từ ngân hàng về tiền mặt, `COMMIT`, rồi `SELECT` cả hai ví.
3. Đổi `COMMIT` thành `ROLLBACK` và chạy lại.

Bạn đã đúng khi hai số dư đổi ở bước 2, giữ nguyên ở bước 3, và tổng luôn là 1.500.000.

## Tự kiểm tra

::::deep[Máy báo `COMMIT` xong, một giây sau thì mất điện. Tiền chuyển có mất không?]
Không. Lúc báo xong, nhật ký đã được ghi xuống đĩa. Bật máy lại, PostgreSQL dựa vào đó để làm lại thay đổi.
::::

::::deep[Vì sao Bình nhận `UPDATE 0`, không phải một lỗi?]
Câu lệnh của Bình đúng, chỉ là khi tới lượt thì không còn dòng nào thoả điều kiện. Chương trình phải đọc con số này, báo "không đủ tiền" và không cộng cho bên nhận.
::::

::::deep[Bạn chỉ chạy đúng một câu UPDATE. Có cần viết `BEGIN` không?]
Không bắt buộc, vì một câu lệnh tự nó đã là một transaction. Viết `BEGIN` khi muốn xem lại kết quả trước khi `COMMIT`.
::::

## Khi phỏng vấn hỏi

:::interview[Transaction là gì, và ACID nghĩa là gì?]{level=junior}
**Transaction là một nhóm câu lệnh được coi như một việc: xong hết hoặc không có gì xảy ra. ACID là bốn điều nó bảo đảm.**

Atomicity: xong hết hoặc không có gì. Consistency: dữ liệu vẫn đúng các luật đã khai báo. Isolation: các transaction chạy cùng lúc không thấy thay đổi chưa `COMMIT` của nhau. Durability: đã `COMMIT` thì còn, kể cả khi mất điện.
:::
