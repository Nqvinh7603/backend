# Phần tử đầu của X-Forwarded-For là thứ client tự viết

Load balancer nối thêm địa chỉ nó thấy vào `X-Forwarded-For`; nó không xoá phần client đã gửi. Request có `X-Forwarded-For: 1.2.3.4` tới nơi thành `1.2.3.4, <ip thật>`, và code này lấy `1.2.3.4`. Kẻ tấn công gửi một giá trị ngẫu nhiên mỗi request, lần nào cũng có bộ đếm mới, không bao giờ bị chặn. Cùng mẹo đó còn khoá được nạn nhân bằng cách gửi IP của họ.

Sửa: bỏ đoạn tự parse, dùng `request.getRemoteAddr()`. Service đã có `server.forward-headers-strategy: native`, nên `RemoteIpValve` của Tomcat đọc header từ bên phải, bỏ qua các proxy tin cậy và đặt địa chỉ client thật vào đó. Nếu load balancer không nằm trong dải internal-proxies mặc định thì cấu hình rõ ra.
