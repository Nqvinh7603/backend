# Executor cho event tạo thread không giới hạn

`Executors.newCachedThreadPool()` tạo thread mới mỗi khi không có thread rảnh, không có mức tối đa. Collector analytics chậm tới 10 giây mỗi lần gọi thì 300 đơn mỗi giây giữ khoảng 3.000 thread bị chặn cùng lúc. Mỗi platform thread giữ stack riêng, nên pod chạm giới hạn bộ nhớ hoặc `OutOfMemoryError: unable to create native thread`, và checkout chết theo, chỉ vì analytics vốn là "best effort".

Sửa: pool có giới hạn, ví dụ `ThreadPoolTaskExecutor` 4 đến 8 thread, hàng đợi 1.000 và rejection policy bỏ (và đếm) event analytics khi đầy. Đặt timeout HTTP cho client. Đo kích thước hàng đợi và số task bị từ chối.
