Báo cáo cuối ngày cộng dồn 100.000 giao dịch theo tài khoản trong một `HashMap<AccountId, Long>`.

**Yêu cầu**

Tính tổng số tiền của từng tài khoản.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng là giao dịch `BANK:number amount`, ví dụ `VCB:0011 250000`; amount nguyên, có thể âm.
- Đầu ra: số tài khoản khác nhau, rồi mỗi tài khoản một dòng `BANK:number total`, theo chuỗi tài khoản tăng dần.

**Giới hạn**

- Tối đa 100.000 dòng, tối đa 1.000 tài khoản.
