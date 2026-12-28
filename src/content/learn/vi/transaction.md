---
title: Transaction
goal: Gộp nhiều câu lệnh thành một việc, xong hết hoặc không có gì xảy ra.
minutes: 17
---

Bạn chuyển 200.000 đồng từ ví tiền mặt sang tài khoản ngân hàng. Đó là hai câu `UPDATE`: trừ một bên, cộng bên kia. Câu đầu vừa chạy xong thì máy mất điện. Tiền đã rời ví này mà chưa tới ví kia.

## Nói dễ hiểu

**Transaction** (giao dịch) gói nhiều câu lệnh thành **một việc**: hoặc xong trọn vẹn, hoặc coi như chưa từng xảy ra.

- `BEGIN`: mở gói.
- `COMMIT`: chốt, từ giờ mọi thay đổi là thật.
- `ROLLBACK`: bỏ, các dòng bạn đã đổi trở lại như cũ.

Giống giỏ hàng trên mạng: chưa bấm "Đặt hàng" thì cửa hàng chưa nhận gì.

## Viết thử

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

Giờ thử đổi ý giữa chừng:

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

Câu `UPDATE` quên `WHERE` đã đưa hai ví về 0, nhưng `ROLLBACK` lấy lại được. Sửa dữ liệu quan trọng thì mở `BEGIN`, sửa, nhìn lại, rồi mới `COMMIT`.

Không viết `BEGIN` thì mỗi câu lệnh tự là một transaction, xong câu nào chốt câu đó.

## Bên trong máy

**Máy chết giữa chừng thì sao?** PostgreSQL có một cuốn nhật ký tên là **write-ahead log** (nhật ký ghi trước). Mọi thay đổi được ghi vào nhật ký trước khi trang dữ liệu được ghi xuống đĩa, và `COMMIT` chỉ báo xong khi dòng "đã chốt" nằm chắc trên đĩa. Khi máy bật lại, PostgreSQL đọc nhật ký để làm lại những thay đổi chưa kịp xuống file dữ liệu; transaction nào không có dòng "đã chốt" thì coi như chưa từng xảy ra.

Vì vậy mất điện sau câu trừ tiền thì ví tiền mặt vẫn còn đủ: chưa có `COMMIT`.

**Người khác thấy gì?** Trước khi bạn `COMMIT`, người khác vẫn đọc số dư cũ.

**Hai người cùng sửa một dòng thì sao?** Ví tiền mặt còn 300.000 đồng, An và Bình cùng muốn trừ 200.000. Cả hai chạy câu này:

```sql
UPDATE wallet SET balance = balance - 200000
WHERE id = 1 AND balance >= 200000;
```

| Lúc | An | Bình |
| --- | --- | --- |
| 1 | `BEGIN`, chạy `UPDATE`, nhận `UPDATE 1` | `BEGIN` |
| 2 | giữ khoá trên dòng số 1 | chạy `UPDATE`, phải **chờ** |
| 3 | `COMMIT` | vẫn chờ |
| 4 | | được đi tiếp, đọc lại số dư mới là 100.000 |
| 5 | | điều kiện `balance >= 200000` sai, nhận `UPDATE 0` |

Ai sửa một dòng thì giữ **khoá** (lock) của dòng đó tới khi `COMMIT` hoặc `ROLLBACK`. Người sau chờ, rồi kiểm tra lại điều kiện trên dữ liệu mới. Người chỉ đọc thì không phải chờ.

## Chỗ hay sai

**Đọc số dư về Java, tính, rồi ghi con số mới.** An và Bình cùng đọc được 300.000, cùng tính ra 100.000, cùng ghi `SET balance = 100000`. Hai lần chi mà ví chỉ bị trừ một lần. Bọc trong `BEGIN` và `COMMIT` cũng không tự chữa được, vì con số tính từ dữ liệu cũ. Hãy để database tính: `SET balance = balance - 200000`.

**Chạy tiếp sau khi có lỗi.** Chuyển 600.000 trong khi ví chỉ còn 300.000:

```sql fails
BEGIN;
UPDATE wallet SET balance = balance + 600000 WHERE id = 2;
UPDATE wallet SET balance = balance - 600000 WHERE id = 1;
```

```output
ERROR:  new row for relation "wallet" violates check constraint "wallet_balance_check"
DETAIL:  Failing row contains (1, Tiền mặt, -300000).
```

Từ lúc này transaction đã hỏng. Câu nào gửi tiếp cũng bị từ chối:

```sql fails
SELECT * FROM wallet;
```

```output
ERROR:  current transaction is aborted, commands ignored until end of transaction block
```

Lối ra duy nhất là kết thúc nó. Bạn có gõ `COMMIT`, máy cũng làm `ROLLBACK`:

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

600.000 đồng đã cộng cho ngân hàng cũng được rút lại.

**Mở transaction rồi để đó.** Khoá còn giữ thì người khác còn chờ. Đừng gửi email hay chờ người dùng bấm nút ở giữa `BEGIN` và `COMMIT`.

## Tự làm

1. Mở một bài bất kỳ ở [Luyện SQL](https://steelreed.com/practice/sql/), dán phần tạo hai ví ở trên vào, thêm một dòng `COMMIT;` ngay sau. Trang này gửi cả đoạn trong một lần, thiếu dòng đó thì `ROLLBACK` ở bước 3 bỏ luôn cả bảng.
2. Viết transaction chuyển 100.000 đồng từ ngân hàng về tiền mặt, `COMMIT`, rồi `SELECT` cả hai ví.
3. Đổi `COMMIT` thành `ROLLBACK` và chạy lại.

Bạn đã đúng khi hai số dư đổi ở bước 2, giữ nguyên ở bước 3, và **tổng** luôn là 1.500.000.

## Tự kiểm tra

::::deep[Máy báo `COMMIT` xong, một giây sau thì mất điện. Tiền chuyển có mất không?]
Không. Lúc báo xong, nhật ký đã nằm chắc trên đĩa. Bật máy lại, PostgreSQL dựa vào đó để làm lại thay đổi.
::::

::::deep[Vì sao Bình nhận `UPDATE 0`, không phải một lỗi?]
Câu lệnh của Bình đúng, chỉ là khi tới lượt thì không còn dòng nào thoả điều kiện. Chương trình phải đọc con số này, báo "không đủ tiền" và không cộng cho bên nhận.
::::

::::deep[Bạn chỉ chạy đúng một câu UPDATE. Có cần viết `BEGIN` không?]
Không bắt buộc, vì một câu lệnh tự nó đã là một transaction. Viết `BEGIN` khi muốn xem lại kết quả trước khi chốt.
::::

## Khi phỏng vấn hỏi

:::interview[Transaction là gì, và ACID nghĩa là gì?]{level=junior}
**Transaction là một nhóm câu lệnh được coi như một việc: xong hết hoặc không có gì xảy ra. ACID là bốn điều nó bảo đảm.**

Atomicity: trọn vẹn hoặc không. Consistency: dữ liệu vẫn đúng các luật đã khai báo. Isolation: các transaction chạy cùng lúc không thấy phần dở dang của nhau. Durability: đã `COMMIT` thì còn, kể cả khi mất điện.
:::
