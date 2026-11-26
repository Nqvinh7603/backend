---
title: "MVCC hoạt động thế nào ở InnoDB và PostgreSQL? Read view được tạo khi nào?"
level: mid
access: pro
order: 30
tags: [mvcc, innodb, postgresql, vacuum]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking]
related: [isolation-levels-read-anomalies, long-transaction-harm-idle-in-transaction, acid-transaction-properties]
---

## Trả lời ngắn

MVCC giữ nhiều phiên bản của một dòng để người đọc không chặn người ghi và ngược lại: mỗi transaction đọc từ một snapshot nhất quán. InnoDB sửa dòng tại chỗ và giữ phiên bản cũ trong undo log; PostgreSQL ghi một tuple mới cho mỗi UPDATE, tuple cũ nằm lại trong bảng chờ VACUUM. Ở REPEATABLE READ, InnoDB tạo read view ở câu SELECT nhất quán đầu tiên rồi dùng suốt transaction; ở READ COMMITTED, mỗi câu SELECT tạo read view mới.

## Giải thích sâu

Read view của InnoDB ghi lại các transaction id đang hoạt động; mỗi dòng có `DB_TRX_ID` và con trỏ `DB_ROLL_PTR` tới undo. Phiên bản nào "chưa thấy được" thì lần theo chuỗi undo để dựng bản cũ.

Vì sao hai câu đọc cùng một dòng ở MySQL REPEATABLE READ có thể ra hai kết quả: SELECT thường đọc snapshot, còn `SELECT ... FOR UPDATE`, `UPDATE`, `DELETE` là current read, đọc bản mới nhất đã commit và khoá nó. Sau khi transaction tự UPDATE một dòng, nó cũng thấy bản của chính mình. Vậy trộn snapshot read và current read trong một transaction sẽ thấy hai "thế giới".

| | InnoDB | PostgreSQL |
|---|---|---|
| Bản cũ ở đâu | Undo log | Ngay trong heap của bảng |
| Dọn dẹp | Purge thread | VACUUM / autovacuum |
| Rủi ro vận hành | History list length tăng, undo phình | Bloat bảng/index, transaction ID wraparound |
| UPDATE | Sửa tại chỗ | Ghi tuple mới, cập nhật mọi index (trừ HOT update) |

PostgreSQL dùng transaction id 32-bit; VACUUM phải "freeze" tuple cũ. Nếu không freeze kịp (autovacuum bị chặn bởi transaction dài), DB sẽ tiến tới wraparound và buộc ngừng nhận ghi để bảo vệ dữ liệu.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: vì sao transaction dài nguy hiểm với MVCC? Nó ghim snapshot cũ, purge/VACUUM không dọn được gì mới hơn nó.
- Ý Senior: bảng UPDATE nhiều trên PG cần `fillfactor` thấp để có HOT update và tinh chỉnh autovacuum theo bảng.
- **Hiểu lầm thường gặp:** MVCC nghĩa là không có khoá. Ghi vẫn khoá dòng; MVCC chỉ giúp đọc không phải chờ.
