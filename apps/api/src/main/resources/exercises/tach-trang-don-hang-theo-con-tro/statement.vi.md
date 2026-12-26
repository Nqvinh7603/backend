App tải 50 đơn mỗi lần cuộn. Đơn mới đến liên tục nên API dùng con trỏ (cursor), không dùng số trang.

**Yêu cầu**

Viết `page(orders, cursor, size)`: trả về tối đa `size` đơn đứng **sau** con trỏ, và con trỏ của trang kế (hoặc `null` nếu đã hết). Phần đọc và in đã có sẵn.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là N và SIZE. N dòng sau là các đơn `CREATED_AT ID`, đã sắp theo CREATED_AT giảm dần, bằng nhau thì ID giảm dần. Các dòng còn lại là lệnh.
- `first`: trang đầu (`cursor` là `null`). `after T I`: các đơn đứng sau vị trí `(T, I)` trong thứ tự trên.
- Đơn mà con trỏ chỉ tới có thể đã bị xoá: vẫn lấy tiếp từ đúng vị trí đó.
- Đầu ra: mỗi lệnh một dòng gồm các ID của trang, hoặc `empty` nếu trang rỗng, rồi ` | next T I` với `(T, I)` là đơn cuối trang, hoặc ` | end` khi sau trang không còn đơn nào.

**Giới hạn**

- 0 ≤ N ≤ 3.000; 1 ≤ SIZE ≤ 100; tối đa 100 lệnh; ID không trùng; 0 ≤ CREATED_AT, ID ≤ 10^13.
