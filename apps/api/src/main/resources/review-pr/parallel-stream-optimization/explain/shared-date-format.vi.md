# Một SimpleDateFormat dùng chung cho mọi thread

`SimpleDateFormat` giữ một `Calendar` thay đổi được bên trong: `format` đặt calendar thành ngày cần in rồi đọc các trường ra. Trước PR này mỗi dòng có instance riêng; giờ các thread song song dùng chung một cái, nên thread A đặt calendar thành 03/11, thread B đặt thành 28/11 trước khi A kịp đọc, và hoá đơn của A in ra ngày của B hoặc lẫn cả hai. Kế toán ghi sổ hoá đơn sai ngày, sai tháng mà không có lỗi nào. `final` chỉ cố định tham chiếu, không cố định state của object.

Sửa: dùng `java.time`. `DateTimeFormatter` immutable, dùng làm hằng an toàn: `DateTimeFormatter.ofPattern("dd/MM/yyyy").withZone(ZONE)` và `DATE_FORMAT.format(invoice.getIssuedAt().toInstant())`.
