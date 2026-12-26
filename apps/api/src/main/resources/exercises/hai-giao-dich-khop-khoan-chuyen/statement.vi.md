Ngân hàng gộp hai giao dịch ví thành một khoản chuyển. Khi đối soát, bạn phải tìm lại hai giao dịch gốc trong 20.000 giao dịch.

**Yêu cầu**

Viết `findPair(amounts, target)`: tìm hai giao dịch **khác nhau** có tổng đúng bằng `target`. Trả về hai chỉ số (từ 0) theo thứ tự tăng dần, hoặc `null` nếu không có.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là N và Q. Dòng hai là N số tiền. Q dòng sau, mỗi dòng một `target`.
- Đầu ra: mỗi `target` một dòng `I J` (in ra đếm từ 1, I < J), hoặc `none`.
- Có nhiều cặp thì chọn cặp có J nhỏ nhất; vẫn còn nhiều thì chọn I nhỏ nhất.

**Giới hạn**

- 1 ≤ N ≤ 20.000; 1 ≤ Q ≤ 30; 1 ≤ số tiền ≤ 10^12.
- 30 lần tìm trên 20.000 giao dịch phải xong trong 2 giây.
