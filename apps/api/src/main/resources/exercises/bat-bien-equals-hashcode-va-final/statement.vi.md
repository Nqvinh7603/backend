Mỗi lô thanh toán có tới 50.000 số tiền, và cùng một số tiền có thể được ghi nhiều cách (`100.00 VND`, `100 vnd`).

**Yêu cầu**

Hoàn thiện value object `Money` (immutable, `equals` và `hashCode` khớp nhau) để `LinkedHashSet<Money>` trong `main` đếm đúng.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là `amount currency`, ví dụ `100.0 vnd`.
- Đầu ra: số lượng số tiền khác nhau, rồi từng số tiền theo thứ tự xuất hiện lần đầu, dạng `100.00 VND`.
- Hai số tiền bằng nhau khi cùng giá trị sau khi làm tròn 2 chữ số thập phân (`HALF_UP`) và cùng loại tiền (không phân biệt hoa thường).

**Giới hạn**

- Tối đa 50.000 dòng; giá trị trong khoảng ±10^15.
