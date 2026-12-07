# Key chi tiết sản phẩm không bao giờ hết hạn

`set(key, value)` không TTL. Mọi đường ghi bỏ sót việc xoá key (import giá hàng loạt bằng SQL, job đồng bộ tồn, lần xoá cache thất bại) thì bản cũ nằm đó vĩnh viễn, không có lưới an toàn nào. Key không hết hạn cũng làm Redis đầy dần: với `maxmemory-policy noeviction` (mặc định), lệnh ghi bắt đầu lỗi OOM; với `volatile-*`, key không TTL không bao giờ được chọn để evict.

Sửa: luôn ghi kèm TTL, ví dụ 10 phút cộng jitter vài chục giây: `set(key, json, ttl)`. TTL là giới hạn trên cho độ cũ của dữ liệu, xoá key khi ghi chỉ làm dữ liệu mới nhanh hơn. Không TTL thì một entry hỏng (`fromJson` ném "Corrupt cache entry", ví dụ sau khi đổi field của `ProductDetail`) làm sản phẩm đó lỗi mãi; nên xoá entry hỏng rồi đọc lại DB.
