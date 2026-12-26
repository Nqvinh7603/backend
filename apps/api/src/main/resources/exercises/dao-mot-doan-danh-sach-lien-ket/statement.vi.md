Hàng đợi giao hàng là một danh sách liên kết đơn. Khi xe quay đầu, các điểm giao từ vị trí M tới N phải đi theo thứ tự ngược lại.

**Yêu cầu**

Viết `reverse(head, m, n)`: đảo đoạn từ nút thứ `m` tới nút thứ `n` (đếm từ 1, tính cả hai đầu) và trả về nút đầu mới. Đổi liên kết `next` của các nút có sẵn, không tạo nút mới, không đổi `id`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là các mã điểm giao. Mỗi dòng sau là một lệnh `M N`, áp dụng lên kết quả của lệnh trước.
- Đầu ra: sau mỗi lệnh, một dòng danh sách hiện tại, cách nhau bằng dấu cách.
- Nếu danh sách bị thành vòng thì in `cycle`; mất nút, thừa nút hoặc có nút mới thì in `broken`. Gặp một trong hai thì dừng.

**Giới hạn**

- 1 đến 5.000 điểm; 1 ≤ M ≤ N ≤ số điểm; tối đa 20 lệnh.
