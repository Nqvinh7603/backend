Class `Box` nhớ hai giá trị gần nhất, để xem lại sau khi nhập. Nó chỉ cất được ghi chú (`String`). Bạn muốn dùng nó cho cả số tiền mà không chép ra class thứ hai.

**Yêu cầu**

(1) Đổi `Box` thành `Box<T>`. (2) Dùng một `Box<Integer>` để nhớ số tiền. (3) In thêm hai dòng về số tiền.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số khoản chi. Mỗi khoản gồm hai dòng: ghi chú, số tiền.
- Đầu ra: ba dòng. Dòng một là hai ghi chú cuối, đã có sẵn. Dòng hai là hai số tiền cuối, ví dụ `Số tiền: 45000 -> 90000`. Dòng ba là số sau trừ số trước, ví dụ `Chênh lệch: 45000`.

**Giới hạn**

- 2 đến 20 khoản chi; số tiền từ 0 đến 100.000.000.
