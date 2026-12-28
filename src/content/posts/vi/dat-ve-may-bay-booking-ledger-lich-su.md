---
title: "Đặt vé máy bay: booking chiều đi/về, ledger double-entry và lịch sử thay đổi"
description: "Khách muốn hoàn riêng chiều về, còn bảng booking chỉ có một cột tổng tiền. Tách booking theo chiều bay và theo khoản, ghi tiền vào sổ kép để PostgreSQL tự chặn khi lệch, rồi giữ lịch sử cho đúng cả khi job và cổng thanh toán cùng sửa một booking."
date: 2026-11-18
area: database
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [line-items, double-entry-ledger, money-modeling, optimistic-locking, audit-history]
---

> Cụm bài **Thiết kế database đặt vé máy bay**: [1. Chuyến bay, ghế và overbooking](/posts/thiet-ke-database-dat-ve-may-bay) · [2. Giữ ghế khi đặt đồng thời](/posts/dat-ve-may-bay-giu-ghe-dong-thoi) · **3. Booking, ledger và lịch sử**

:::summary
Một booking nên tách thành phần đầu, từng chiều bay và từng khoản tiền, để hoàn hay đổi một phần được. Tiền ra vào ghi ở sổ kép: mỗi giao dịch có từ hai dòng trở lên, cộng lại bằng 0, và database kiểm điều đó lúc commit. Nơi nào đổi trạng thái booking cũng phải kiểm và tăng `version` rồi ghi lịch sử trong cùng transaction, kể cả job chạy nền.
:::

::::sheet
### Booking có ba tầng
Như hoá đơn có line item: **header** `booking`, mỗi chiều bay một `booking_direction`, mỗi khoản tiền một `booking_line`. Hoàn chiều về là tìm direction `RETURN`.

```mermaid
flowchart TD
  B["booking: tổng tiền, trạng thái, version"] --> D1["direction AWAY"]
  B --> D2["direction RETURN"]
  D1 --> L1["line: vé, phí, VAT"]
  D2 --> L2["line: vé, phí, VAT"]
  D1 --> T["ticket: mỗi khách một vé"]
```

### Lưu tiền đúng cách
Tiền lưu `bigint` theo **đơn vị nhỏ nhất** kèm mã tiền tệ: 1.500.000đ là `1500000`, USD lưu cent. Không dùng `float`/`double`.

- VAT làm tròn theo dòng khác VAT của tổng: lệch 1 đồng
- Chốt **một** quy tắc làm tròn, viết ở một chỗ
- `total_amount` trên header: denormalize có chủ đích
- Canh tổng bằng CHECK và truy vấn đối soát

### Sổ cái ghi kép
Mỗi giao dịch có **≥ 2 bút toán**, tổng bằng 0 (nợ dương, có âm), **chỉ thêm** không sửa; sai thì ghi giao dịch đảo.

| Sự kiện | Bút toán |
| --- | --- |
| Khách trả 6.820.000đ | Nợ GATEWAY_CLEARING / Có CUSTOMER_PREPAID |
| Tiền về trừ phí 1,1% | Nợ BANK, Nợ GATEWAY_FEE / Có GATEWAY_CLEARING |
| Chuyến đã bay | Nợ CUSTOMER_PREPAID / Có REVENUE |

### DB ép cân bằng
CHECK chỉ nhìn một dòng. PostgreSQL dùng **constraint trigger trì hoãn** tới COMMIT; tổng khác 0 thì cả transaction rollback.

```sql
CREATE CONSTRAINT TRIGGER entry_balanced
  AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_txn_balanced();
-- MySQL: kiểm tra trong code + đối soát
```

### Optimistic lock và lịch sử
Nhiều nguồn cùng sửa booking (khách, IPN, job, tổng đài). Mỗi lần ghi kèm **`WHERE version = ?`**, rồi ghi `booking_history` trong cùng transaction.

| | Optimistic lock |
| --- | --- |
| Booking | Hợp: hiếm khi hai người cùng sửa |
| Bộ đếm ghế chuyến cháy vé | Hại: bão retry |
| Bulk UPDATE, script tay | Đi vòng `@Version` và history |

### Ghi nhớ
- Bảng `entry` nhiều dòng vì tiền về trừ phí có ba chân.
- Tên bảng `ledger_transaction`, không dùng từ khoá `transaction`.
- `UNIQUE (booking_id, version)` trên history thêm một lớp chặn.
- Một lượt đặt vé: TX1 checkout, TX2 khi IPN báo đã trả.
### Điểm phỏng vấn
- Vì sao không lưu tiền bằng double? → Nhị phân, 0,1 + 0,2 ≠ 0,3, sai số cộng dồn.
- Optimistic lock hoạt động thế nào? → `WHERE version = ?`; 0 dòng là có người ghi trước.
- Vì sao không chỉ hai cột nợ/có? → Giao dịch thật có hơn hai chân.
### Lỗi thường gặp
- Job bulk UPDATE sang `EXPIRED` không tăng version, không ghi history.
- Để số CCCD, hộ chiếu dạng plaintext, không mã hoá, trong bảng `passenger`.
- Optimistic lock cho bộ đếm ghế: retry tăng theo bình phương.
::::

Một khách mua vé khứ hồi 6.820.000đ, tuần sau xin hoàn riêng chiều về. Nhân viên tổng đài mở booking ra, thấy đúng một cột `amount`. Không chỗ nào ghi chiều về giá bao nhiêu, gồm những phí gì, nên đành lấy tổng chia đôi, dù hai chiều hiếm khi cùng giá.

## Chiều về phải tính riêng được

```mermaid
erDiagram
    BOOKING ||--|{ BOOKING_DIRECTION : "1 hoặc 2 chiều"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "vé, phí, VAT"
    BOOKING_DIRECTION ||--o{ TICKET : "mỗi khách một vé"
    LEDGER_TRANSACTION ||--|{ ENTRY : "tổng bằng 0"
```

Hoá đơn siêu thị đã giải bài này từ lâu: phần đầu ghi ai mua và tổng tiền, bên dưới là từng dòng. Booking cũng vậy. `booking` giữ người đặt, trạng thái và tổng tiền. `booking_direction` mỗi chiều bay một dòng. `booking_line` ghi từng khoản của chiều đó: giá vé, phí, VAT. Hoàn chiều về là tìm chiều `RETURN` rồi cộng các dòng của nó.

Tổng tiền ở `booking` tính lại được từ các dòng, nhưng cứ lưu, vì đó là con số đã gửi sang cổng thanh toán. Thêm một câu đối soát chạy hằng ngày để báo khi hai bên lệch.

Lệch hay đến từ làm tròn. Ba dòng 333.333đ, VAT 10%: làm tròn từng dòng rồi cộng được 99.999đ, tính trên tổng thì ra 100.000đ. Cách nào cũng được, miễn cả hệ thống dùng một cách, viết ở một chỗ, và lưu số đã làm tròn vào `booking_line`. Tiền để kiểu `bigint` theo đơn vị nhỏ nhất, kèm mã tiền tệ. Đừng dùng `double`, sai số của nó cộng dồn.

## Cổng thanh toán giữ lại 75.020đ

Khách trả 6.820.000đ, vài hôm sau ngân hàng chỉ nhận được 6.744.980đ, vì cổng trừ phí 1,1%. Nếu chỉ có cột `paid = true` thì không ai giải thích được số chênh. Kế toán ghi mỗi lần tiền di chuyển thành một giao dịch, trong đó cộng các dòng lại luôn bằng 0:

```text
PAYMENT   GATEWAY_CLEARING +6820000   CUSTOMER_PREPAID -6820000
PAYOUT    BANK             +6744980   GATEWAY_FEE        +75020   GATEWAY_CLEARING -6820000
```

`GATEWAY_CLEARING` là tiền cổng đang giữ hộ. Hai giao dịch trên xong thì nó về 0, còn nếu không về 0 nghĩa là cổng chưa chuyển đủ. AI hay đề nghị bảng gọn hơn, mỗi giao dịch một dòng với hai cột `debit_account` và `credit_account`. Bảng đó không ghi nổi giao dịch thứ hai, vì nó có ba dòng.

Số dòng thì tuỳ ý, vậy lấy gì bảo đảm tổng bằng 0? `CHECK` chỉ nhìn được một dòng. PostgreSQL có loại trigger chờ tới lúc `COMMIT` mới chạy, khi mọi dòng đã vào đủ:

```sql
CREATE TABLE entry (
  txn_id     bigint NOT NULL REFERENCES ledger_transaction,
  account_id int    NOT NULL REFERENCES account,
  amount     bigint NOT NULL CHECK (amount <> 0)          -- nợ dương, có âm, đơn vị nhỏ nhất
);

CREATE FUNCTION check_txn_balanced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT coalesce(sum(amount), 0) FROM entry WHERE txn_id = NEW.txn_id) <> 0 THEN
    RAISE EXCEPTION 'ledger transaction % is not balanced', NEW.txn_id;
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER entry_balanced AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_txn_balanced();
-- giao dịch một bút toán +100: lỗi ở COMMIT. Thêm REVOKE UPDATE, DELETE ON entry.
```

Ghi một dòng +100 rồi commit, PostgreSQL trả về `ledger transaction 1 is not balanced` và huỷ cả transaction. Sổ này chỉ thêm, không sửa. Ghi nhầm thì thêm một giao dịch đảo ngược, nên quyền `UPDATE` và `DELETE` bị thu lại. Cổng hay báo kết quả (IPN) hai lần, vì vậy mã giao dịch của cổng cần `UNIQUE` để không ghi sổ hai lượt. MySQL không có trigger loại này, phải kiểm trong code và chạy câu `GROUP BY txn_id HAVING sum(amount) <> 0` hằng ngày.

## Ai đổi trạng thái, lúc nào

Booking có nhiều nơi cùng sửa: khách, IPN, tổng đài, job dọn booking quá hạn. Hai bên cùng đọc rồi cùng ghi thì bên sau đè bên trước. Thêm cột `version` là đủ: câu ghi nào cũng kèm `WHERE version = ?` và tăng nó lên một, sửa được 0 dòng nghĩa là có người vừa ghi trước. JPA làm việc này bằng `@Version` và ném `ObjectOptimisticLockingFailureException`.

Trong cùng transaction, chép một dòng vào `booking_history`: phiên bản mấy, trạng thái gì, ai đổi. Tổng đài sẽ mở bảng này nhiều hơn bạn nghĩ. Đừng mang `version` sang bộ đếm ghế, ở đó hàng trăm request đọc cùng một phiên bản, một người thắng còn lại thử lại hết. Chỗ đó dùng [UPDATE có điều kiện](https://steelreed.com/posts/dat-ve-may-bay-giu-ghe-dong-thoi/).

Còn một thứ nữa nằm gần booking là giấy tờ hành khách. Số CCCD và hộ chiếu là dữ liệu cá nhân, được bảo vệ theo Luật 91/2025/QH15 có hiệu lực từ 01/01/2026. Mã hoá cột đó, khoá để trong KMS, và che nó trong log.

## Bài tập

### Bài 1: Job dọn booking quá hạn

Job này chạy mỗi phút, xong thì trả ghế của các booking hết hạn. AI ghi "an toàn vì booking có `@Version`". Tuần đầu có 3 booking ở trạng thái `PAID` mà ghế đã bán cho người khác, còn `booking_history` không có dòng nào về việc hết hạn. Chuyện gì đã xảy ra, và bạn sửa thế nào?

```java
@Modifying
@Query("update Booking b set b.status = 'EXPIRED' where b.status = 'PENDING' and b.payBy < :now")
int expireOverdue(@Param("now") Instant now);
```

::::deep[Lời giải Bài 1]
`UPDATE` viết tay kiểu này đi thẳng xuống database, Hibernate không thêm `version` vào. IPN đọc booking khi nó còn `PENDING`, version 1. Job đổi sang `EXPIRED` và trả ghế, nhưng version vẫn là 1. IPN ghi `PAID` với `WHERE version = 1`, khớp, và đè lên. Lịch sử trống vì không ai ghi nó.

```sql
UPDATE booking SET status = 'EXPIRED', version = version + 1
WHERE status = 'PENDING' AND pay_by < now()
RETURNING booking_id, version;
```

Lấy các dòng trả về để ghi `booking_history` ngay trong transaction đó. Giờ IPN tới sau sẽ sửa được 0 dòng. Lúc này tiền đã trừ mà booking đã hết hạn, nên đừng chỉ ghi log rồi bỏ qua: ghi sổ khoản tiền vừa nhận, rồi đưa booking vào hàng chờ hoàn tiền hoặc xếp lại ghế.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| line item | /laɪn ˈaɪ.təm/ | dòng chi tiết | "Fees and VAT are separate line items under each direction." |
| round trip | /raʊnd trɪp/ | khứ hồi | "A round trip is one booking with two direction rows." |
| minor unit | /ˈmaɪ.nər ˈjuː.nɪt/ | đơn vị tiền nhỏ nhất | "We store money as a bigint in minor units plus a currency code." |
| double-entry | /ˈdʌb.əl ˈen.tri/ | ghi sổ kép | "Every money movement is a double-entry transaction whose entries sum to zero." |
| ledger | /ˈledʒ.ər/ | sổ cái | "Balances are derived from the ledger, never updated in place." |
| append-only | /əˈpend ˈoʊn.li/ | chỉ thêm, không sửa | "Entries are append-only; mistakes are fixed with a reversing transaction." |
| clearing account | /ˈklɪr.ɪŋ əˈkaʊnt/ | tài khoản trung gian | "The gateway clearing account should net to zero after settlement." |
| unearned revenue | /ʌnˈɝːnd ˈrev.ə.nuː/ | doanh thu chưa thực hiện | "Ticket money is unearned revenue until the flight departs." |
| optimistic locking | /ˌɑːp.təˈmɪs.tɪk ˈlɑː.kɪŋ/ | khoá lạc quan | "Optimistic locking works for bookings because concurrent edits are rare." |
| audit trail | /ˈɔː.dɪt treɪl/ | lịch sử thay đổi phục vụ kiểm toán | "The history table gives us an audit trail of every status change." |
| deferred constraint | /dɪˈfɝːd kənˈstreɪnt/ | ràng buộc kiểm tra lúc commit | "A deferred constraint trigger checks that each transaction balances at commit." |
