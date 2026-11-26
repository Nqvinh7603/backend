Mỗi dòng stdin là một lệnh chuyển `TIER amount` (VND), ví dụ `PREMIUM 200000`. Phí theo hạng:

| Hạng | Phí |
|---|---|
| `STANDARD` | cố định 1100 |
| `PREMIUM` | 0,5% số tiền, làm tròn 2 chữ số `HALF_UP` |
| `VIP` | 0 |

Với mỗi lệnh, in `TIER amount fee total` (mọi số có đúng 2 chữ số thập phân). Dòng cuối in `FEE total` là tổng phí đã thu.

Chọn phí bằng đa hình: mỗi hằng của `enum Tier` mang một `FeePolicy`; không `switch`/`if` trên hạng. Hạng lạ hoặc số tiền ≤ 0 thì in `REJECTED <dòng gốc>` và bỏ qua.
