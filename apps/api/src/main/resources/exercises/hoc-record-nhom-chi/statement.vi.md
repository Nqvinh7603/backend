Cuối tháng bạn muốn biết tiền đi đâu nhiều nhất: ăn uống, đi lại hay sách vở. Mỗi khoản chi là một record `Expense`, nhóm chi là enum `Category`.

**Yêu cầu**

Viết hàm `totalOf(expenses, category)`: trả về tổng số tiền của các khoản thuộc nhóm `category`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số khoản chi. Mỗi khoản gồm ba dòng: nội dung, nhóm (`FOOD`, `TRANSPORT` hoặc `BOOKS`), số tiền.
- Đầu ra: ba dòng, mỗi nhóm một dòng, ví dụ `Ăn uống: 85000`. Phần in đã có sẵn.
- Nhóm không có khoản nào thì tổng là 0.

**Giới hạn**

- 0 đến 20 khoản chi; số tiền từ 0 đến 10.000.000.
