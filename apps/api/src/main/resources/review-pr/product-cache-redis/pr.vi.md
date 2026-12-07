Trang chi tiết sản phẩm chiếm 70% lượt đọc DB (p95 180 ms). PR này thêm cache-aside bằng Redis.

**Thay đổi**
- `ProductQueryService.getProduct`: đọc Redis trước; miss thì đọc DB rồi ghi lại JSON vào Redis.
- Sản phẩm không tồn tại được cache bằng một giá trị đánh dấu, để id rác không đánh thẳng vào DB.
- `ProductAdminService.updatePrice`: xoá key cache khi đổi giá để người dùng thấy giá mới.

**Kiểm thử**
- Local: lần đọc đầu 160 ms, các lần sau 3 ms. Đổi giá xong đọc lại thấy giá mới.
