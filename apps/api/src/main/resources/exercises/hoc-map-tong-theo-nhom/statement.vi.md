Bạn tự đặt tên nhóm chi: hôm nay "Ăn uống", mai thêm "Thú cưng". Chương trình phải tính tổng từng nhóm mà không biết trước có những nhóm nào.

**Yêu cầu**

Hoàn thành hàm `totalByCategory(expenses)`: trả về map từ tên nhóm tới tổng số tiền của nhóm đó.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số khoản chi. Mỗi khoản gồm hai dòng: tên nhóm, số tiền. Số âm là tiền được hoàn lại.
- Đầu ra: mỗi nhóm một dòng, nhóm nào xuất hiện trước thì in trước. Dòng cuối là số nhóm. Phần đọc và in đã có sẵn.
- `LinkedHashMap` có sẵn trong hàm giúp giữ đúng thứ tự đó.

**Giới hạn**

- 0 đến 50 khoản chi; mọi tổng đều nằm trong khoảng của `int`.
