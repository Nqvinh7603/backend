# Cache riêng từng pod mà không có TTL giữ quyền đã thu hồi ở các pod khác

Caffeine nằm trong từng JVM, mà service chạy 3 pod. Kể cả khi evict đã chạy đúng, `removeMember` chạy trên một pod và chỉ xoá entry của pod đó; hai pod còn lại vẫn giữ quyền cũ của Bob, và load balancer gửi hai phần ba request của Bob tới đó. PR còn bỏ `expireAfterWrite`, giới hạn duy nhất cho độ cũ của dữ liệu, nên các bản sao đó không bao giờ hết hạn. Spec dùng chung nên `countries` và `plans` cũng mất TTL 1 giờ.

Sửa: giữ TTL cho mọi cache làm lưới an toàn, ngắn với dữ liệu bảo mật (ví dụ `expireAfterWrite=60s`), và chấp nhận thu hồi quyền mất tối đa chừng đó; hoặc chuyển `permissions` sang cache dùng chung (Redis) để một lần evict tới mọi pod, hoặc phát lệnh invalidate (Redis pub/sub, Kafka) tới tất cả pod.
