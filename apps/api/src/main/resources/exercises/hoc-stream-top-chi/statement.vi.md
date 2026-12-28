Sổ chi tiêu cả năm có 100 khoản. Bạn muốn biết trong nhóm ăn uống, khoản nào tốn nhất và cả nhóm hết bao nhiêu.

**Yêu cầu**

Viết hai hàm bằng stream. `top(all, category, k)` trả về tối đa `k` khoản tốn nhất của nhóm, từ lớn tới nhỏ. `totalOf(all, category)` trả về tổng tiền của nhóm.

**Đầu vào / Đầu ra**

- Đầu vào: tên nhóm, rồi `k`, rồi số khoản chi. Mỗi khoản gồm ba dòng: ghi chú, tên nhóm, số tiền.
- Đầu ra: mỗi khoản một dòng, dòng cuối là tổng. Phần đọc và in đã có sẵn.
- Hai khoản bằng tiền nhau thì khoản nhập trước đứng trước.

**Giới hạn**

- 0 đến 100 khoản chi; `k` từ 1 đến 10; số tiền từ 1 đến 1.000.000.000. Tổng có thể vượt khoảng của `int`.
