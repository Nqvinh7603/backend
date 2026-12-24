**Request changes.** Cứ 10 phút job lại đọc cả bảng session lên bộ nhớ, và càng nặng đúng lúc bảng cần dọn càng lớn.

**Chặn merge**
- `SessionCleanupJob.java:26` gọi `findAll()` rồi lọc trong Java; 1,5 triệu phiên là 1,5 triệu entity trên heap mỗi lần chạy, sau đó `:33` xoá từng dòng một.

**Nên sửa**
- `SessionCleanupJob.java:25` đổi giờ treo tường địa phương thành instant như thể đó là UTC; server ở UTC+7 có mốc cắt vượt lên tương lai 7 tiếng, phiên còn hạn bị xoá.

**Điểm tốt**
- Cron đặt trong `application.yml`, mỗi môi trường chỉnh được mà không cần build lại, và job log số dòng đã xoá.
- Không có phiên hết hạn thì job dừng sớm và chỉ ghi log `debug`, nên log `info` không bị rác.

**Test nên thêm**
- `@DataJpaTest` có cả phiên hết hạn và còn hạn, chạy với `TZ=Asia/Ho_Chi_Minh` và `Clock` cố định: phiên còn 1 tiếng nữa mới hết hạn phải còn nguyên.
- Test khẳng định job chỉ chạy một câu `DELETE` (đếm câu lệnh qua Hibernate statistics), không phải mỗi dòng một câu.
