Bảng `user_session` chỉ tăng chứ không giảm vì phiên hết hạn không bao giờ bị xoá. PR này thêm job dọn định kỳ.

**Thay đổi**
- `SessionCleanupJob`: chạy theo cron, lấy các phiên có `expiresAt` trước thời điểm hiện tại rồi xoá, ghi log số phiên đã xoá.
- `application.yml`: thêm `session.cleanup.cron`, mặc định 10 phút một lần. `@EnableScheduling` đã có sẵn trên `ShopApplication`.

**Kiểm thử**
- Local: tạo 3 phiên hết hạn và 2 phiên còn hạn, chạy job tay: còn lại đúng 2 phiên.
- Log ghi `Removed 3 expired sessions`.
