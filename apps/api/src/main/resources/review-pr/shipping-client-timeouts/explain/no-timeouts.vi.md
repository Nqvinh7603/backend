# Lời gọi tới hãng vận chuyển không có connect timeout hay read timeout

Builder chỉ đặt base URL và API key; cả code lẫn `application.yml` đều không đặt timeout. Với request factory mặc định (JDK `HttpClient` hoặc `HttpURLConnection`) thì không có read timeout: hãng nhận connection rồi không trả lời, lời gọi chờ mãi. Giờ cao điểm 18:00 hãng bị treo; mỗi lần bấm "Giao hàng" giữ chết một thread Tomcat, sau 200 lần bấm cả fulfilment service ngừng trả lời, kể cả các endpoint không dính gì tới hãng. Vòng retry cũng không bao giờ chạy, vì không có exception nào được ném.

Sửa: gắn request factory có giới hạn rõ, ví dụ `JdkClientHttpRequestFactory` bọc một `HttpClient` có connect timeout 2 s, kèm `setReadTimeout(Duration.ofSeconds(10))`. Chọn read timeout theo p99 của hãng, và thêm circuit breaker để khi hãng chết thì fail nhanh.
