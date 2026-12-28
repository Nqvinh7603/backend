Khách muốn xem đơn hàng còn bao nhiêu nếu giảm 10%, 20%. Chương trình tính thử, nhưng thử xong thì đơn gốc cũng bị giảm giá theo.

**Yêu cầu**

`copyOf` đang trả về chính đơn được đưa vào, nên `trial` và `order` cùng chỉ một object. Sửa `copyOf` để nó trả về một đơn mới có nội dung giống hệt.

**Đầu vào / Đầu ra**

- Đầu vào: ba dòng của đơn (tên khách, đơn giá, số lượng), rồi số lần thử, rồi mỗi dòng một mức giảm tính theo phần trăm.
- Đầu ra: mỗi lần thử một dòng, dòng cuối là đơn gốc. Phần in đã có sẵn.
- Mỗi lần thử đều tính từ đơn gốc, không cộng dồn các lần giảm trước.

**Giới hạn**

- Đơn giá từ 1.000 đến 1.000.000, chia hết cho 100; số lượng từ 1 đến 100; 1 đến 5 lần thử; mức giảm từ 0 đến 100.
