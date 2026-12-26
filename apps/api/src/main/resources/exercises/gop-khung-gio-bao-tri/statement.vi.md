Mười đội cùng đăng ký giờ bảo trì trong một ngày. Trang trạng thái cần danh sách gọn và tổng số phút hệ thống ngừng.

**Yêu cầu**

Viết `merge(windows)`: gộp các khung giờ chồng nhau hoặc chạm nhau, trả về danh sách tăng dần theo giờ bắt đầu.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng một khung `HH:MM HH:MM` (bắt đầu, kết thúc), theo thứ tự đăng ký, không theo thứ tự giờ.
- Đầu ra: mỗi khung sau khi gộp một dòng `HH:MM HH:MM`, rồi dòng cuối `total M` với M là tổng số phút.
- Hai khung **chạm nhau** cũng gộp: `01:00 02:00` và `02:00 03:00` thành `01:00 03:00`.
- Không có khung nào thì chỉ in `total 0`.

**Giới hạn**

- Tối đa 1.000 khung, có thể không có khung nào; 00:00 ≤ bắt đầu < kết thúc ≤ 24:00.
