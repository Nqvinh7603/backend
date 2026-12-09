# Không giới hạn `size`

`size` lấy thẳng từ query string rồi đưa vào `PageRequest.of`. `size=1000000` là một truy vấn trả 400.000 `OrderSummary`, giữ hết trên heap rồi serialize thành JSON hàng trăm MB: vài request như vậy (do bug ở frontend, do script export của merchant, hay do cố ý) là đủ đẩy JVM vào GC liên tục hoặc `OutOfMemoryError`. `size=0` thì `PageRequest.of` ném `IllegalArgumentException` và trả 500. `page` có `@Min(0)` nhưng `size` lại không có gì.

Sửa: `@Min(1) @Max(100) int size`, hoặc kẹp lại `Math.min(size, 100)`. Nếu dùng `Pageable` do Spring MVC tạo thì cấu hình `spring.data.web.pageable.max-page-size=100`. Merchant cần lấy hết đơn thì làm endpoint export riêng chạy nền và stream ra file.
