Cuối ngày bạn chép 10 khoản chi từ giấy vào máy. Chỉ một dòng gõ nhầm `30k` là cả chương trình dừng, các dòng sau không được cộng.

**Yêu cầu**

Có hai chỗ cần viết. (1) `readAmount` ném `IllegalArgumentException` khi số tiền không lớn hơn 0. (2) `main` bắt exception của từng dòng, in thông báo rồi đọc tiếp dòng sau.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số dòng cần đọc. Sau đó mỗi dòng một số tiền, có thể gõ sai hoặc để trống.
- Đầu ra: mỗi dòng một kết quả, theo bảng dưới. Dòng cuối là `Tổng: ` và tổng các số hợp lệ.

| Dòng nhập | In ra |
| --- | --- |
| Hợp lệ | `Đã ghi 45000` |
| Không phải số nguyên | `Không phải số: 30k` |
| Là số nhưng không lớn hơn 0 | `Phải lớn hơn 0: -5` |

**Giới hạn**

- 1 đến 20 dòng; số tiền và tổng đều nằm trong khoảng của `int`.
