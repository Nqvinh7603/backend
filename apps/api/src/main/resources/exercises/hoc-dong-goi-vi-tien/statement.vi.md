Ví điện tử nhận lệnh nạp và rút từ nhiều nơi trong app. Ví phải tự giữ luật của mình, dù ai gọi tới.

**Yêu cầu**

Viết hàm `withdraw(int amount)`. Rút được thì trừ tiền và trả về `true`. Sai luật thì trả về `false` và giữ nguyên số dư.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số lệnh. Mỗi lệnh gồm hai dòng: `NAP` hoặc `RUT`, rồi số tiền.
- Đầu ra: mỗi lệnh một dòng `xong` hoặc `từ chối`, cuối cùng là số dư. Phần in đã có sẵn.
- Ba luật khi rút: số tiền phải lớn hơn 0, không quá 5.000.000 mỗi lần, không quá số dư.

**Giới hạn**

- 1 đến 20 lệnh; số tiền từ -10.000.000 đến 10.000.000.
