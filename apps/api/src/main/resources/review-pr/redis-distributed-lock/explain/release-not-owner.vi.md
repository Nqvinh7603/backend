# Nhả lock xoá key mà không kiểm tra ai đang giữ

`release` chạy `DEL lock:payout:42` bất kể giá trị trong key là gì; token ngẫu nhiên được ghi lúc lấy lock nhưng không bao giờ được so. Diễn biến: pod B giữ lock, lease hết hạn khi lệnh gọi ngân hàng còn chạy, pod A lấy lock và bắt đầu trả tiền. B xong, xoá key của A, thế là pod C lấy được lock khi A vẫn đang chạy. Mỗi lần lock hết hạn lại thêm một lượt chi trả song song.

Sửa: truyền token vào `release`, chỉ xoá khi giá trị vẫn bằng token, gộp trong một bước nguyên tử bằng Lua script: `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0`. `GET` rồi `DEL` trong Java vẫn dính race.
