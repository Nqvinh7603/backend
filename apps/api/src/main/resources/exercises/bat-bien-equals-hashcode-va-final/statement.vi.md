Mỗi dòng của stdin là một số tiền `amount currency`, ví dụ `100.00 VND` hoặc `100.0 vnd`. Hai số tiền **bằng nhau** khi cùng giá trị (sau khi làm tròn về 2 chữ số thập phân, `HALF_UP`) và cùng loại tiền (không phân biệt hoa thường).

Hoàn thiện value object `Money` (bất biến, `equals` + `hashCode` khớp nhau) để `LinkedHashSet<Money>` trong `main` đếm đúng.

In ra số lượng số tiền khác nhau, rồi từng số tiền theo thứ tự xuất hiện lần đầu, dạng `100.00 VND`.

Giới hạn: tối đa 50.000 dòng; giá trị trong khoảng ±10^15.
