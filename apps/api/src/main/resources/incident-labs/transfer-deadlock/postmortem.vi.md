## Tóm tắt

Tối thứ Sáu 04/12 (12:40–13:18 UTC, giờ ăn tối ở Việt Nam), tính năng mới "Chia đều và thanh toán" được bật 100%. Settlement worker của nó chạy song song mọi khoản nợ trong nhóm, nên lượt chuyển A→B và lượt B→A thường tới cùng một lúc. `TransferService` khóa tài khoản nguồn rồi mới khóa tài khoản đích, nên hai transaction đó khóa cùng hai dòng theo thứ tự ngược nhau. Postgres phát hiện khoảng 540 deadlock mỗi phút, hủy một bên của mỗi cặp (SQLSTATE 40P01) và wallet-service trả 500 cho khoảng 3,7% lượt chuyển tiền; chừng 1 trên 6 nhóm settle-up bị thanh toán dở dang. Database, connection pool và JVM vẫn khỏe suốt thời gian đó.

## Diễn biến (UTC)

| Giờ | Sự kiện |
| --- | --- |
| 20/11 | Settlement worker được vá "retry 3 lần khi gặp CannotAcquireLockException"; ở mức bật 25%, bản vá che đi 2–5 deadlock mỗi ngày |
| 12:30 | Cờ `group-settle-up` từ 25% lên 100% |
| 12:31–12:40 | Những deadlock đầu tiên: mỗi lần là một lỗi 500 từ wallet-service, nhưng worker retry vẫn thành công nên chưa nhóm nào hỏng |
| 12:41 | Cao điểm bữa tối: settle-up lên khoảng 57 request/giây, deadlock tăng lên khoảng 540/phút, 5xx lên 3,7% |
| 12:47 | Alert TransferHighErrorRate (SEV2) bắn ở mức 3,7% |
| 12:50 | On-call nhận INC-2418 |
| 12:53 | Loại trừ phía ứng dụng: CPU 41%, GC dừng lâu nhất 14 ms, Hikari 9/20 active, 0 pending |
| 12:58 | Loại trừ tải database: CPU 27%, nhưng 26 phiên chờ Lock (toàn khóa dòng, 0 khóa mức relation, 0 seq scan trên accounts) |
| 13:04 | `pg_stat_activity`: các phiên chặn nhau theo từng cặp, cùng câu `select ... from accounts where id = $1 for update` |
| 13:09 | Tìm ra quy luật: mỗi deadlock là hai lượt chuyển trong cùng một nhóm, ngược chiều nhau |
| 13:18 | Tắt khẩn: `group-settle-up` về 0% |
| 13:20 | Deadlock về 0 |
| 13:26 | Alert tự đóng |
| 05/12 | Deploy bản sửa (khóa tài khoản theo thứ tự id); 06/12 bật lại cờ 100%, 0 deadlock |

## Nguyên nhân gốc

`TransferService.transfer` gọi `findByIdForUpdate(from)` rồi mới `findByIdForUpdate(to)`. Vì vậy thứ tự khóa đi theo chiều dòng tiền. Khi A→B và B→A cùng chạy:

1. T1 khóa A, T2 khóa B (mỗi bên một round trip, vài ms);
2. T1 xin khóa B nên chờ T2, T2 xin khóa A nên chờ T1.

Không bên nào có thể xong. Sau `deadlock_timeout` (1 s), Postgres duyệt đồ thị chờ (wait-for graph), thấy vòng và hủy một transaction. Mỗi deadlock vì thế tốn một lỗi 500 và trọn một giây chờ khóa (lock wait p99 1,05 s, p99 chuyển tiền 1,35 s). Trước khi ra tính năng, hai người chuyển tiền ngược chiều cho nhau trong cùng một giây là chuyện hiếm; settle-up biến nó thành chuyện thường, vì nó bắn mọi khoản nợ giữa các thành viên cùng lúc.

Retry của worker làm mọi thứ tệ hơn: nó che các dấu hiệu sớm suốt hai tuần, và trong sự cố, mỗi lần retry lại xếp vào đúng hàng chờ khóa cũ. Nâng isolation không giúp gì (SERIALIZABLE vẫn khóa dòng y như vậy và còn thêm lỗi 40001); pool, GC và index của `accounts` đều ổn.

## Cách sửa

Khóa các dòng theo một thứ tự toàn cục, không phụ thuộc chiều chuyển, rồi mới xác định dòng nào là nguồn, dòng nào là đích:

```java
long firstId = Math.min(fromId, toId), secondId = Math.max(fromId, toId);
Account first = accounts.findByIdForUpdate(firstId).orElseThrow(() -> new AccountNotFoundException(firstId));
Account second = accounts.findByIdForUpdate(secondId).orElseThrow(() -> new AccountNotFoundException(secondId));
Account from = first.id() == fromId ? first : second;
Account to = first.id() == fromId ? second : first;
// kiểm tra số dư, hai lệnh update và dòng sổ cái: giữ nguyên, cùng một transaction
```

Hai lượt chuyển trên cùng một cặp giờ xếp hàng ở id nhỏ hơn, thay vì mỗi bên giữ đúng thứ bên kia cần. Các lượt chuyển trên tài khoản không liên quan vẫn chạy song song. Một cách tương đương là một câu lệnh duy nhất `select ... where id in (?, ?) order by id for update`.

Vì sao không dùng các cách sửa nhanh: retry nạn nhân chỉ che deadlock và thêm tải; một lock chung cho cả service (`synchronized`, một advisory lock duy nhất) tuần tự hóa mọi lượt chuyển; bỏ `for update` và trông vào `update` sẽ mang lost update quay lại; tách trừ tiền và cộng tiền thành hai transaction thì mất tính nguyên tử.

## Phòng ngừa

- Luật code và test: mọi đường code khóa nhiều hơn một dòng của cùng một bảng đều khóa theo thứ tự id (một helper `lockAccountsInOrder(ids...)` dùng chung).
- Alert khi `pg_stat_database.deadlocks > 0` trong 5 phút và khi có dòng `log_lock_waits`; deadlock là bug cần sửa, không phải nhiễu để retry.
- Chỉ retry 40P01 / 40001 quanh cả transaction, và đếm mỗi lần retry thành metric, để việc che lỗi hiện ra trên dashboard.
- Load test cho tính năng tạo chuyển tiền hàng loạt: cố ý sinh các cặp ngược chiều.
- Bật dần tính năng làm thay đổi cách ghi dữ liệu (25% → 50% → 100%), lấy metric deadlock làm điều kiện đi tiếp.

## Phỏng vấn: "Kể về một sự cố bạn từng xử lý"

**Tình huống**: tối thứ Sáu, tính năng chia hóa đơn nhóm vừa bật 100% thì khoảng 4% lượt chuyển tiền trong ví bắt đầu lỗi "deadlock detected". **Nhiệm vụ**: tôi trực on-call; phải chặn lỗi, rồi tìm ra vì sao luồng chuyển tiền chạy ổn nhiều năm giờ lại deadlock. **Hành động**: tôi loại trừ năng lực hệ thống trước: CPU ứng dụng, GC và connection pool bình thường, CPU Postgres 27%. Postgres có 26 phiên chờ khóa dòng, theo từng cặp, cùng một câu `select ... for update`. Báo cáo deadlock cho thấy hai lượt chuyển của cùng một nhóm, ngược chiều nhau: service khóa nguồn trước đích sau, nên A→B và B→A khóa cùng hai dòng theo thứ tự ngược. Chúng tôi tắt feature flag (deadlock về 0 sau hai phút), rồi ra bản sửa khóa hai tài khoản theo thứ tự id, kèm alert trên bộ đếm deadlock. **Kết quả**: hai ngày sau tính năng bật lại 100% với 0 deadlock; chúng tôi cũng gỡ bỏ cơ chế retry âm thầm đã che vấn đề suốt hai tuần.

## Người phỏng vấn thường hỏi tiếp

- *Vì sao Postgres mất trọn một giây mới gỡ mỗi deadlock?* Postgres chỉ chạy kiểm tra deadlock sau khi một phiên đã chờ đủ `deadlock_timeout` (mặc định 1 s), vì kiểm tra tốn kém và đa số lượt chờ tự kết thúc.
- *Retry khi deadlock có sai không?* Retry cả transaction khi gặp 40P01 là lưới an toàn hợp lệ, nhưng ở đây nó là "cách sửa" duy nhất: nguyên nhân vẫn còn, mỗi lần retry lại vào hàng chờ, còn log thì im lặng.
- *Nếu không biết trước mọi dòng cần khóa thì sao?* Khóa theo thứ tự xác định những gì biết trước, phần còn lại dùng `NOWAIT` hoặc `lock_timeout` kèm retry, hoặc thiết kế lại để mỗi transaction chỉ chạm một dòng (ví dụ sổ cái chỉ insert, số dư tính hoặc cập nhật bất đồng bộ).
- *SERIALIZABLE hay optimistic locking có giúp không?* SERIALIZABLE vẫn khóa dòng khi `for update` và còn thêm lỗi serialization. Optimistic locking (cột version) không chặn nhau nhưng biến xung đột thành retry, rất tốn trên tài khoản nóng.
- *Làm sao tìm lỗi thứ tự khóa trong code base lớn?* Đọc DETAIL của deadlock trong log Postgres cùng `log_lock_waits`, lấy câu lệnh của cả hai process, rồi tìm mọi đường code khóa cùng một bảng hai lần.
