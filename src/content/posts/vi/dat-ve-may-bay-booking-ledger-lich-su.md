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
### Tách booking theo chiều bay và khoản tiền
Mỗi chiều bay là một dòng `booking_direction`, mỗi khoản tiền là một dòng `booking_line`. Hoàn chiều về thì cộng các khoản của chiều `RETURN`.

```mermaid
flowchart TD
  B["booking: tổng tiền, trạng thái, version"] --> D1["direction AWAY"]
  B --> D2["direction RETURN"]
  D1 --> L1["line: vé, phí, VAT"]
  D2 --> L2["line: vé, phí, VAT"]
  D1 --> T["ticket: mỗi khách một vé"]
```

### Lưu tiền bằng bigint và làm tròn VAT
Tiền lưu kiểu `bigint` theo **đơn vị nhỏ nhất** kèm mã tiền tệ, ví dụ 1.500.000đ là `1500000`.

- Làm tròn VAT từng dòng có thể lệch 1 đồng so với tính trên tổng
- Cả hệ thống dùng chung một quy tắc làm tròn
- `booking` vẫn lưu tổng tiền đã gửi sang cổng
- Đối soát hằng ngày để phát hiện tổng bị lệch

### Ghi sổ kép (double-entry ledger)
Mỗi giao dịch có từ hai **bút toán** trở lên, nợ dương, có âm và tổng bằng 0. Ghi sai thì thêm một giao dịch đảo ngược.

| Sự kiện | Bút toán |
| --- | --- |
| Khách trả 6.820.000đ | Nợ GATEWAY_CLEARING / Có CUSTOMER_PREPAID |
| Cổng chuyển tiền về, trừ phí 1,1% | Nợ BANK, Nợ GATEWAY_FEE / Có GATEWAY_CLEARING |
| Chuyến đã bay | Nợ CUSTOMER_PREPAID / Có REVENUE |

### Constraint trigger kiểm tổng bằng 0 lúc COMMIT
`CHECK` chỉ xem được một dòng. **Constraint trigger** của PostgreSQL kiểm tổng lúc COMMIT, khác 0 thì huỷ cả transaction.

```sql
CREATE CONSTRAINT TRIGGER entry_balanced
  AFTER INSERT ON entry
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_txn_balanced();
-- MySQL: kiểm tra trong code + đối soát
```

### Optimistic lock và lịch sử booking
Nhiều nơi cùng sửa một booking. Với **optimistic lock**, câu ghi nào cũng kèm `WHERE version = ?`, tăng `version` và ghi `booking_history` trong cùng transaction.

| Nơi dùng | Optimistic lock có hợp không |
| --- | --- |
| Booking | Hợp, vì hiếm khi sửa cùng lúc |
| Bộ đếm ghế chuyến đông khách | Không hợp, vì hầu hết phải thử lại |
| Bulk UPDATE, script tay | Phải tự tăng `version` và ghi lịch sử |

### Ghi nhớ
- Mỗi bút toán là một dòng `entry`, vì có giao dịch cần ba bút toán.
- Đặt tên bảng `ledger_transaction` vì `transaction` là từ khoá SQL.
- `UNIQUE (booking_id, version)` chặn lịch sử trùng phiên bản.
- Đặt vé gồm hai transaction, lúc checkout và lúc IPN báo đã trả tiền.
### Điểm phỏng vấn
- Vì sao không lưu tiền bằng double? → Số nhị phân không lưu đúng 0,1 nên sai số cộng dồn.
- Optimistic lock hoạt động thế nào? → Câu ghi kèm `WHERE version = ?`, 0 dòng là có người ghi trước.
- Vì sao không dùng hai cột nợ và có? → Lúc cổng trừ phí cần ba bút toán.
### Lỗi thường gặp
- Job bulk UPDATE sang `EXPIRED` mà quên tăng `version` và ghi lịch sử.
- Lưu số CCCD, hộ chiếu trong bảng `passenger` mà không mã hoá.
- Dùng optimistic lock cho bộ đếm ghế nên nhiều request phải thử lại.
::::

Một khách mua vé khứ hồi 6.820.000đ, tuần sau xin hoàn riêng chiều về. Nhân viên tổng đài mở booking ra, thấy đúng một cột `amount`, không ghi chiều về giá bao nhiêu. Họ đành lấy tổng chia đôi, dù hai chiều hiếm khi cùng giá.

## Tách booking theo chiều bay và từng khoản tiền

**Lưu booking như một hoá đơn: mỗi chiều bay một dòng, mỗi khoản tiền một dòng, thì hoàn riêng được từng chiều.**

```mermaid
erDiagram
    BOOKING ||--|{ BOOKING_DIRECTION : "1 hoặc 2 chiều"
    BOOKING_DIRECTION ||--|{ BOOKING_LINE : "vé, phí, VAT"
    BOOKING_DIRECTION ||--o{ TICKET : "mỗi khách một vé"
    LEDGER_TRANSACTION ||--|{ ENTRY : "tổng bằng 0"
```

| Bảng | Giữ gì |
| --- | --- |
| `booking` | Người đặt, trạng thái, tổng tiền đã gửi sang cổng thanh toán |
| `booking_direction` | Mỗi chiều bay một dòng |
| `booking_line` | Từng khoản của chiều đó: giá vé, phí, VAT |

Hoàn chiều về là cộng các dòng của chiều `RETURN`. Tổng ở `booking` và tổng các dòng có thể lệch do làm tròn, nên cần một câu đối soát chạy hằng ngày.

| VAT 10% cho ba dòng 333.333đ | Kết quả |
| --- | --- |
| Làm tròn từng dòng rồi cộng | 99.999đ |
| Tính trên tổng | 100.000đ |

- Chọn một cách cho cả hệ thống, viết ở một chỗ, lưu số đã làm tròn vào `booking_line`.
- Lưu tiền kiểu `bigint` theo đơn vị nhỏ nhất, kèm mã tiền tệ. Sai số của `double` cộng dồn.

## Ghi thanh toán và phí cổng vào sổ kép (double-entry)

**Ghi mỗi lần tiền di chuyển thành một giao dịch có các dòng cộng lại bằng 0, để giải thích được mọi khoản chênh.**

Khách trả 6.820.000đ, ngân hàng chỉ nhận 6.744.980đ vì cổng trừ phí 1,1%, tức 75.020đ. Cột `paid = true` không giải thích được số chênh này.

```text
PAYMENT   GATEWAY_CLEARING +6820000   CUSTOMER_PREPAID -6820000
PAYOUT    BANK             +6744980   GATEWAY_FEE        +75020   GATEWAY_CLEARING -6820000
```

`GATEWAY_CLEARING` là tiền cổng đang giữ hộ, chưa về 0 thì cổng chưa chuyển đủ. Bảng một dòng với hai cột `debit_account` và `credit_account` không ghi được giao dịch thứ hai, vì nó có ba dòng.

`CHECK` chỉ nhìn được một dòng. Để kiểm tổng, PostgreSQL có loại trigger chờ tới lúc `COMMIT` mới chạy:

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

- Ghi một dòng +100 rồi commit: PostgreSQL báo `ledger transaction 1 is not balanced` và huỷ cả transaction.
- Ghi nhầm: thêm một giao dịch đảo ngược. Quyền `UPDATE`, `DELETE` bị thu lại.
- Cổng báo kết quả (IPN) hai lần: đặt `UNIQUE` cho mã giao dịch của cổng.
- MySQL không có trigger loại này: kiểm trong code và chạy `GROUP BY txn_id HAVING sum(amount) <> 0` hằng ngày.

## Dùng version và booking_history khi nhiều nơi cùng sửa booking

**Mỗi câu ghi kèm `WHERE version = ?` và tăng `version` lên một. Sửa được 0 dòng nghĩa là có người vừa ghi trước.**

Khách, IPN, tổng đài và job dọn booking quá hạn đều sửa booking. Không có `version` thì bên ghi sau đè bên ghi trước.

| Việc | Cách làm |
| --- | --- |
| Kiểm phiên bản trong JPA | `@Version`, ném `ObjectOptimisticLockingFailureException` khi bị ghi trước |
| Trả lời vì sao booking đổi trạng thái | Cùng transaction, ghi `booking_history`: số phiên bản, trạng thái mới, người đổi |
| Bộ đếm ghế | Dùng [UPDATE có điều kiện](https://steelreed.com/posts/dat-ve-may-bay-giu-ghe-dong-thoi/), vì `version` khiến hàng trăm request phải thử lại |

Số CCCD và hộ chiếu của hành khách là dữ liệu cá nhân, được bảo vệ theo Luật 91/2025/QH15 có hiệu lực từ 01/01/2026. Mã hoá cột đó, để khoá trong KMS (dịch vụ giữ khoá), và che nó trong log.

## Bài tập

### Bài 1: Job chuyển booking quá hạn sang EXPIRED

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
