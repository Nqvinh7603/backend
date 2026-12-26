Màn hình xem log nhảy tới một mốc giờ trong file đã sắp theo thời gian. Mỗi lần đọc một dòng là một lần chạm đĩa.

**Yêu cầu**

Viết `firstAtOrAfter(log, t)`: trả về chỉ số (từ 0) của dòng **đầu tiên** có thời gian ≥ `t`; không có thì trả về `log.size()`. Chỉ đọc dữ liệu qua `log.timeAt(i)` và `log.size()`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là N và Q. Dòng hai là N mốc thời gian (ms) tăng dần, có thể trùng nhau. Q dòng sau, mỗi dòng một giá trị `t`.
- Đầu ra: mỗi `t` một dòng `SỐ_DÒNG THỜI_GIAN` (số dòng đếm từ 1), hoặc `none` khi mọi dòng đều trước `t`.
- Một lần tìm đọc quá 40 lần `timeAt` thì in `too many reads`.

**Giới hạn**

- 1 ≤ N ≤ 20.000; 1 ≤ Q ≤ 1.000; 0 ≤ thời gian, `t` ≤ 10^15.
