Sổ chi tiêu có 45 khoản, mỗi trang hiện 20 khoản. Màn hình cần biết phải bỏ qua bao nhiêu dòng, có mấy trang, và đang hiện từ dòng nào tới dòng nào.

**Yêu cầu**

Từ `total`, `page` và `size`, tính bốn biến:

- `offset`: số dòng phải bỏ qua trước trang này.
- `pages`: tổng số trang.
- `first`, `last`: dòng đầu và dòng cuối của trang, đếm từ 1. Trang không có dòng nào thì `first` phải lớn hơn `last`.

**Đầu vào / Đầu ra**

- Đầu vào: ba dòng, lần lượt là tổng số dòng, số thứ tự của trang (trang đầu là **0**), và cỡ trang.
- Đầu ra: ba dòng như ví dụ. Phần đọc và in đã có sẵn.

**Giới hạn**

- Tổng từ 0 đến 1.000.000; trang từ 0 đến 10.000; cỡ trang từ 1 đến 100.
