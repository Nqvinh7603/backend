# Lưu và tính tiền bằng double

`double` là số dấu phẩy động nhị phân (IEEE 754): 0,1 hay 0,7 không biểu diễn chính xác được. `0.7 + 0.1` ra `0.7999999999999999`, nên ví vừa được cộng 0,7 rồi 0,1 sẽ bị `debit(0.8)` từ chối với lỗi thiếu tiền. Sai số còn cộng dồn qua hàng triệu giao dịch, và cột `double precision` trong DB mang theo đúng sai số đó.

Sửa: dùng `BigDecimal` (cột `numeric(19,2)`, so sánh bằng `compareTo`, tạo từ chuỗi chứ không từ `double`), hoặc `long` theo đơn vị nhỏ nhất. Tiền VND không có xu nên `long` đồng là đủ và nhanh nhất.
