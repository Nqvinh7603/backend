---
title: "Optimistic và pessimistic locking khác nhau thế nào? Khi nào dùng cái nào?"
level: mid
access: pro
order: 80
tags: [optimistic-locking, pessimistic-locking, concurrency]
posts: [optimistic-va-pessimistic-locking, transaction-isolation-locking, orm-va-jpa-phan-2]
related: [optimistic-locking-version-column, jpa-lock-mode-types-pessimistic-write, lost-update-write-skew-serializable]
---

## Trả lời ngắn

Pessimistic locking giả định xung đột sẽ xảy ra nên khoá trước khi đọc (`SELECT ... FOR UPDATE`), người khác phải chờ. Optimistic locking giả định xung đột hiếm: không khoá, chỉ kiểm tra lúc ghi bằng cột `version` (`UPDATE ... WHERE id = ? AND version = ?`), nếu 0 dòng bị ảnh hưởng thì báo xung đột để retry hoặc báo người dùng. Tranh chấp thấp, transaction ngắn hoặc dài qua nhiều request → optimistic; tranh chấp cao trên ít dòng nóng → pessimistic.

## Giải thích sâu

| | Optimistic | Pessimistic |
|---|---|---|
| Cơ chế | Version check khi ghi | Khoá dòng khi đọc |
| Xung đột thấp | Gần như miễn phí | Tốn chi phí khoá, chờ |
| Xung đột cao | Retry liên tục, lãng phí | Xếp hàng có trật tự |
| Qua nhiều request (form sửa) | Được, version gửi kèm | Không được, không thể giữ khoá qua HTTP |
| Rủi ro | Lỗi phải xử lý ở UI/retry | Deadlock, giữ connection |

Ví dụ có số liệu: sửa hồ sơ khách hàng, mỗi bản ghi vài lần sửa mỗi ngày → xác suất hai người sửa cùng lúc gần 0, optimistic. Kho hàng flash sale 1.000 request/giây vào cùng một SKU → optimistic có thể khiến 90% request thất bại và retry dồn dập; dùng UPDATE nguyên tử có điều kiện (`SET stock = stock - 1 WHERE stock > 0`) hoặc pessimistic, hoặc xếp hàng.

Vì sao `synchronized` không giải được race condition khi ghi DB: nó chỉ khoá trong một JVM. Chạy 3 instance thì 3 khoá độc lập; ngoài ra còn job, admin tool, service khác cùng ghi. Ranh giới đúng của tính đúng đắn là database.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: UPDATE nguyên tử có điều kiện được xếp vào loại nào? Nó dùng khoá dòng ngắn của chính câu UPDATE, thường là lựa chọn tốt nhất cho bộ đếm.
- Ý Senior: nói được con số tranh chấp và chi phí retry thay vì "tuỳ trường hợp".
- **Hiểu lầm thường gặp:** optimistic luôn nhanh hơn vì không khoá. Dưới tranh chấp cao, retry làm nó chậm hơn.
