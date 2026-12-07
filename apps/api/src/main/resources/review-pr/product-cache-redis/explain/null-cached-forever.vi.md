# Giá trị "không tồn tại" bị cache vĩnh viễn

Cache giá trị rỗng là cách chống cache penetration, nhưng ở đây `NOT_FOUND` không có TTL. Ai đó mở `/products/1201` trước khi sản phẩm đó được tạo (bot, link xem trước, id tăng dần) thì sau khi tạo xong, sản phẩm vẫn 404 mãi, vì đường tạo sản phẩm không xoá key. Kẻ tấn công gửi id ngẫu nhiên thì mỗi id thành một key sống mãi, bộ nhớ Redis đầy dần.

Sửa: giá trị đánh dấu có TTL ngắn (30–60 giây), xoá key khi tạo sản phẩm. Id ngẫu nhiên số lượng lớn thì chặn trước bằng kiểm định dạng hoặc Bloom filter thay vì cache từng id.
