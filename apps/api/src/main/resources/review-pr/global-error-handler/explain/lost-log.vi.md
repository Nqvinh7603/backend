# Lỗi bất ngờ biến mất khỏi log server

Trước PR này, exception không được xử lý đi tới servlet container và được log ở mức ERROR kèm stack trace. Giờ advice đã xử lý nên Spring và Tomcat không log gì nữa, dòng duy nhất là `log.debug(...)` chỉ có message. Production chạy ở mức INFO, nên một NullPointerException làm hỏng 3% lượt thanh toán không để lại dòng log nào: người trực thấy biểu đồ 5xx tăng mà không có gì để đọc.

Sửa: trong handler bắt-tất-cả, gọi `log.error("Unexpected error on {} {}", request.getMethod(), request.getRequestURI(), e)`, truyền exception làm tham số cuối để SLF4J in stack trace. Ghi cùng một `traceId` vào log và vào response.
