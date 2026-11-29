---
title: "MVCC hoạt động thế nào ở InnoDB và PostgreSQL? Read view được tạo khi nào?"
level: mid
access: pro
order: 130
subtopic: acid-isolation
tags: [mvcc, innodb, postgresql, vacuum]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking]
related: [isolation-levels-read-anomalies, long-transaction-harm-idle-in-transaction, acid-transaction-properties]
---

## Trả lời ngắn

**MVCC** (kiểm soát đồng thời nhiều phiên bản) giữ nhiều phiên bản của một dòng để **người đọc không chặn người ghi** và ngược lại: mỗi transaction đọc từ một snapshot nhất quán. **InnoDB** sửa dòng tại chỗ, giữ bản cũ trong **undo log**; **PostgreSQL** ghi **tuple mới** cho mỗi UPDATE, tuple cũ nằm lại trong bảng chờ VACUUM. Ở REPEATABLE READ, InnoDB tạo **read view ở câu SELECT đầu tiên** rồi dùng suốt transaction; ở READ COMMITTED, **mỗi câu SELECT** tạo read view mới.

## 1. InnoDB dựng phiên bản cũ thế nào?

- **Read view** ghi lại các transaction id đang hoạt động lúc tạo.
- Mỗi dòng có **`DB_TRX_ID`** (ai sửa cuối) và **`DB_ROLL_PTR`** (con trỏ tới undo).
- Phiên bản nào "chưa thấy được" thì lần theo chuỗi undo để dựng bản cũ.

## 2. Vì sao cùng transaction đọc một dòng ra hai kết quả?

```sql
-- MySQL, REPEATABLE READ
SELECT balance FROM account WHERE id = 1;             -- 500 (snapshot)
SELECT balance FROM account WHERE id = 1 FOR UPDATE;  -- 300 (current read, bản mới nhất)
```

SELECT thường đọc **snapshot**; `FOR UPDATE`, `UPDATE`, `DELETE` là **current read**: đọc bản mới nhất đã commit và khoá nó. Trộn hai kiểu là thấy hai "thế giới".

## 3. InnoDB và PostgreSQL khác nhau ra sao?

| Tiêu chí | InnoDB | PostgreSQL |
|---|---|---|
| Bản cũ ở đâu | Undo log | Ngay trong heap của bảng |
| Dọn dẹp | Purge thread | VACUUM / autovacuum |
| Rủi ro vận hành | History list length tăng, undo phình | Bloat bảng/index, transaction ID wraparound |
| UPDATE | Sửa tại chỗ | Ghi tuple mới, cập nhật mọi index (trừ HOT update) |

## 4. Wraparound là gì?

PostgreSQL dùng **transaction id 32-bit**; VACUUM phải "freeze" tuple cũ. Không freeze kịp (autovacuum bị chặn bởi transaction dài) thì DB tiến tới wraparound và **buộc ngừng nhận ghi** để bảo vệ dữ liệu.

## Tóm tắt

- MVCC: nhiều phiên bản, đọc không chặn ghi.
- InnoDB: undo log; PostgreSQL: tuple mới trong bảng.
- RR: một read view cho cả transaction; RC: mỗi câu một read view.
- Snapshot read khác current read.

## Câu hỏi nối tiếp

- **Transaction dài nguy hiểm với MVCC thế nào?** Ghim snapshot cũ: purge/VACUUM không dọn được gì mới hơn nó.
- **Bảng UPDATE nhiều trên PostgreSQL?** `fillfactor` thấp để có HOT update (cập nhật không đụng index), tinh chỉnh autovacuum theo bảng.
- **PostgreSQL RR tạo snapshot lúc nào?** Ở câu lệnh đầu tiên của transaction, không phải lúc `BEGIN`.
- **Bẫy:** "MVCC nghĩa là không có khoá." Ghi vẫn khoá dòng; MVCC chỉ giúp đọc không phải chờ.
