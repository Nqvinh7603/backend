# Miss đồng loạt đổ hết xuống DB (cache stampede)

Nhánh miss không có gì gom các request lại. Sản phẩm đang flash sale nhận 3.000 request/giây; key vừa bị xoá (đổi giá, Redis evict, deploy xoá sạch cache) thì mọi request tới trong lúc câu `findDetailById` chạy (khoảng 150 ms) đều miss và cùng chạy câu đó: khoảng 450 câu truy vấn nặng cho một key. Pool connection cạn, p99 của cả site tăng theo.

Sửa: chỉ một request được nạp lại mỗi key. Trong một instance dùng single-flight (`ConcurrentHashMap<Long, CompletableFuture<…>>`). Nhiều instance thì khoá ngắn bằng `SET key:lock NX PX 3000`, request khác chờ một chút hoặc trả bản cũ. Key nóng thì làm mới trước khi hết hạn (refresh-ahead), cộng TTL có jitter để nhiều key không hết hạn cùng lúc.
