Thẻ tín dụng thu phí 1,5% trên tổng chi mỗi tháng. Bạn muốn tự tính lại con số trên sao kê, đúng tới từng đồng.

**Yêu cầu**

Viết hai hàm. `totalOf(expenses, month)` trả về tổng tiền các khoản thuộc đúng tháng đó của đúng năm đó. `feeOf(total, percent)` trả về phí, làm tròn tới đồng, từ nửa đồng trở lên thì làm tròn lên.

**Đầu vào / Đầu ra**

- Đầu vào: tháng (`2026-12`), phần trăm phí (`1.5`), số khoản chi. Mỗi khoản gồm hai dòng: ngày (`2026-12-03`), số tiền.
- Đầu ra: hai dòng, tổng và phí. Phần đọc và in đã có sẵn.

**Giới hạn**

- 0 đến 50 khoản chi; số tiền từ 1 đến 2.000.000.000, tổng có thể vượt khoảng của `int`; phần trăm từ 0 đến 100, tối đa 2 chữ số lẻ.
