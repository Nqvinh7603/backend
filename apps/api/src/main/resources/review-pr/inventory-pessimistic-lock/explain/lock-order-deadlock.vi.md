# Lock theo thứ tự trong giỏ nên hai giỏ có thể deadlock

Mỗi dòng lock row `Stock` của nó bằng `SELECT ... FOR UPDATE` theo đúng thứ tự client gửi. Giỏ A là [điện thoại, ốp lưng], giỏ B là [ốp lưng, điện thoại]: A lock điện thoại, B lock ốp lưng, rồi mỗi bên chờ row bên kia đang giữ. PostgreSQL phát hiện vòng chờ sau `deadlock_timeout` (1 giây) và huỷ một checkout bằng lỗi. Flash sale có nhiều giỏ chung vài SKU hot, lại thêm lệnh gọi thanh toán giữ lock lâu, nên chuyện này xảy ra nhiều lần mỗi phút.

Sửa: luôn lock theo một thứ tự chung. Gộp các dòng theo SKU, lock bằng một query `where s.sku in :skus order by s.sku` với `PESSIMISTIC_WRITE`. Deadlock còn sót thì retry bằng cách chạy lại cả transaction.
