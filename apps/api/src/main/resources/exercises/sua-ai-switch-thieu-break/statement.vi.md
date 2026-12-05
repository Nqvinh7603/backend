Ngân hàng thu phí mỗi lần rút tiền theo 4 hạng khách.

**Yêu cầu**

Tính phí và tổng tiền của từng lần rút theo bảng:

| Hạng | Phí (đồng) |
| --- | --- |
| `PLATINUM`, `GOLD` | 0 |
| `SILVER` | 1100 |
| `BASIC` | 3300 |

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là một lần rút `TIER AMOUNT`.
- Đầu ra: mỗi dòng in `TIER AMOUNT fee=PHÍ total=AMOUNT+PHÍ`; hạng không có trong bảng thì in `TIER unknown`.

**Giới hạn**

- Tối đa 1000 dòng; 1 ≤ AMOUNT ≤ 10^10.
