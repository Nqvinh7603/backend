Cổng chuyển tiền thu phí theo 3 hạng khách, và sắp có thêm hạng mới.

**Yêu cầu**

Tính phí từng lệnh bằng đa hình: mỗi hằng của `enum Tier` mang một `FeePolicy`; không `switch`/`if` trên hạng.

| Hạng | Phí |
|---|---|
| `STANDARD` | cố định 1100 |
| `PREMIUM` | 0,5% số tiền, làm tròn 2 chữ số `HALF_UP` |
| `VIP` | 0 |

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là lệnh `TIER amount` (VND), ví dụ `PREMIUM 200000`.
- Đầu ra: mỗi lệnh in `TIER amount fee total`; dòng cuối `FEE total` là tổng phí đã thu. Mọi số có đúng 2 chữ số thập phân.
- Hạng lạ (tên hạng phân biệt hoa thường), số tiền không phải số hoặc ≤ 0: in `REJECTED <dòng gốc>` và bỏ qua lệnh đó.

**Giới hạn**

- Chỉ có 3 hạng trong bảng; số tiền là số thập phân.
