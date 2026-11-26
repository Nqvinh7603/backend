---
title: "Khi dữ liệu thay đổi, nên update hay xoá key cache, và ghi DB trước hay xoá cache trước?"
level: mid
access: free
order: 60
tags: [invalidation, consistency]
posts: [cache-aside-va-invalidation]
related: [cache-aside-pattern, cache-db-consistency-race, cache-write-strategies]
---

## Trả lời ngắn

Mặc định nên xoá key thay vì update, và làm theo thứ tự: ghi DB, commit, rồi mới xoá cache. Xoá an toàn hơn vì hai writer đồng thời cập nhật cache có thể ghi đè theo sai thứ tự, còn xoá thì lần đọc sau luôn nạp bản mới nhất từ DB. Xoá cache trước khi ghi DB mở ra cửa sổ để reader nạp lại giá trị cũ.

## Giải thích sâu

### Vì sao không update cache

Writer A ghi DB giá trị 1, writer B ghi DB giá trị 2. Nếu thứ tự set cache bị đảo (B set 2 trước, A set 1 sau) thì cache giữ 1 trong khi DB là 2, và sai đến hết TTL. Ngoài ra update cache đòi tính lại cả object (có thể là kết quả join nhiều bảng) ở mọi chỗ ghi, tốn công và dễ quên. Xoá key thì idempotent, thứ tự không quan trọng.

### Vì sao ghi DB trước

Nếu xoá cache trước: (1) writer xoá key, (2) reader miss, đọc DB vẫn là giá trị cũ vì writer chưa commit, (3) reader set cache giá trị cũ, (4) writer commit. Cache giờ giữ dữ liệu cũ đến hết TTL. Cửa sổ này rộng bằng cả thời gian transaction, rất dễ xảy ra.

Ghi DB rồi xoá sau commit vẫn còn một race hiếm (reader đọc DB cũ ngay trước commit nhưng set cache sau lần xoá), nhưng cửa sổ hẹp hơn nhiều. Phải xoá sau khi commit thật, ví dụ dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` trong Spring, không xoá bên trong method `@Transactional`.

Một số đội dùng "delayed double delete": xoá ngay sau commit, rồi xoá lần nữa sau vài trăm ms để dọn giá trị cũ mà reader chậm vừa nạp.

## Mẹo trả lời / Câu hỏi nối tiếp

- Luôn có TTL làm lưới an toàn cuối cùng: dù invalidation hỏng, dữ liệu cũ cũng tự hết hạn.
- Hỏi tiếp: xoá cache thất bại thì sao? Retry qua hàng đợi hoặc dùng CDC đọc binlog để xoá.
- Ý Senior: update cache chỉ hợp lý khi có một writer duy nhất theo key và có version để so sánh.
- **Hiểu lầm thường gặp:** xoá cache bên trong `@Transactional` là "sau khi ghi". Lúc đó transaction chưa commit, reader vẫn đọc được giá trị cũ.
