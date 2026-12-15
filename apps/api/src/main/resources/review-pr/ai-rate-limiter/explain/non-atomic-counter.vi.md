# get, tăng, put: request đồng thời làm mất lượt đếm

`ConcurrentHashMap` chỉ làm từng lời gọi riêng lẻ thread-safe, không làm cả chuỗi `get`, tăng, `put` thành nguyên tử. Kẻ tấn công mở 50 connection, bắn 50 lần login cùng lúc: cả 50 thread `get` được window có count 3, cùng tính ra 4, cùng `put` 4. Map dừng ở 4 thay vì 53, mọi lần thử đều lọt. Lặp lại các đợt như vậy là được hàng trăm lần đoán mật khẩu hay OTP mỗi phút, trong khi giới hạn chỉ là 10. MockMvc test gửi lần lượt nên không thấy lỗi này.

Sửa: gộp đọc, sửa, ghi thành một bước nguyên tử theo key bằng `compute`: `windows.compute(clientIp, (ip, w) -> w == null || w.id() != windowId ? new Window(windowId, 1) : w.increment())`, rồi kiểm tra window trả về. Hoặc dùng Bucket4j.
