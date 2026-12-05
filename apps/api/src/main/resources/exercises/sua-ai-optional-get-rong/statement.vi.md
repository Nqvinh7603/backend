Hệ thống gửi email nhắc thanh toán cho khoảng 1000 hoá đơn; một số khách đã bị xoá khỏi danh sách.

**Yêu cầu**

In tên khách của từng hoá đơn, hoặc `deleted` khi khách không còn.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: các dòng `customer ID NAME`, rồi các dòng `invoice INV ID` (hoá đơn `INV` của khách `ID`).
- Đầu ra: mỗi hoá đơn, theo thứ tự vào, in `INV NAME`, hoặc `INV deleted` nếu khách không có trong danh sách.

**Giới hạn**

- Tối đa 1000 dòng; mọi dòng `customer` đứng trước các dòng `invoice`.
