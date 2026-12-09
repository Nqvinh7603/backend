# Secret ký token thật nằm sẵn làm giá trị mặc định

`${JWT_SECRET:shop-api-jwt-secret-...}` đưa một khoá ký dùng được vào git. Môi trường nào quên đặt `JWT_SECRET` (staging mới dựng, biến bị đổi tên trong Helm chart) thì app vẫn khởi động bình thường với giá trị công khai này thay vì báo lỗi. Ai từng đọc repo, kể cả người đã nghỉ việc hay một bản fork bị lộ, đều ký được token admin hợp lệ. Xoá đi rồi giá trị vẫn còn trong lịch sử git.

Sửa: không đặt mặc định trong `application.yml`, giữ `${JWT_SECRET}` để thiếu secret là app dừng ngay lúc khởi động. Giá trị cho local để trong `application-local.yml` (git ignore) hoặc file `.env`, production lấy từ secret manager. Giá trị này đã lộ nên không dùng ở đâu nữa.
