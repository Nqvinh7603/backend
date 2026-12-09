# Bộ đếm không bao giờ bị xoá nên map chỉ có tăng

Mỗi key mới tạo một entry nằm đó mãi: window hết hạn chỉ bị ghi đè khi đúng IP đó quay lại. Traffic thật thêm hàng chục nghìn IP mỗi ngày; với header giả được, kẻ tấn công thêm một entry mỗi request, một triệu request để lại khoảng một triệu entry (cỡ 100 MB) trên heap cho tới khi pod chết vì `OutOfMemoryError`. Giới hạn còn tính theo từng JVM: 4 replica sau load balancer thì một client thực tế được gấp 4 lần giới hạn cấu hình.

Sửa: giữ bộ đếm trong nơi tự hết hạn. Trong một JVM, dùng Caffeine cache với `expireAfterWrite(window)` và `maximumSize`. Muốn giới hạn đúng trên mọi replica, dùng bộ đếm Redis (`INCR` cộng `EXPIRE` trong Lua script) hoặc Bucket4j với backend Redis.
