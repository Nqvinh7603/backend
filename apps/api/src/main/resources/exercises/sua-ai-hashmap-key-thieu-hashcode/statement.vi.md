Mỗi dòng stdin là một giao dịch `BANK:number amount`, ví dụ `VCB:0011 250000` (amount là số nguyên, có thể âm). Chương trình cộng dồn số tiền theo tài khoản trong một `HashMap<AccountId, Long>`.

In ra số tài khoản khác nhau, rồi mỗi tài khoản một dòng `BANK:number total`, xếp theo chuỗi tài khoản tăng dần.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

Giới hạn: tối đa 100.000 dòng, tối đa 1.000 tài khoản.
