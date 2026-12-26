Ba nguồn đẩy đơn vào, bốn worker xử lý. Hàng đợi phải có giới hạn để không ngốn hết bộ nhớ khi worker chậm.

**Yêu cầu**

Viết `run(sources, consumers, capacity, handler)`: mỗi nguồn một luồng producer, đúng `consumers` luồng gọi `handler.handle`, nối với nhau bằng một `BlockingQueue` chứa tối đa `capacity` đơn. Khi mọi đơn đã xử lý và mọi luồng đã dừng thì trả về `Report`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số consumer và capacity. Mỗi dòng sau là một nguồn, gồm các số tiền; số âm là đơn mà `handle` ném `RuntimeException`.
- `handle` trả về số tiền đã thu. Đơn ném lỗi tính vào `failed`, không cộng tiền, và không được làm dừng worker.
- Đầu ra: `done`, `failed`, `total`, rồi hai dòng kiểm của harness: `consumers ok` khi có đủ worker chạy cùng lúc, `backlog ok` khi số đơn đã lấy khỏi nguồn mà chưa xử lý không vượt `capacity + số nguồn + số consumer`.
- Producer chỉ gọi `next()` khi sắp đưa đơn vào hàng đợi.

**Giới hạn**

- 1 đến 4 nguồn, mỗi nguồn 0 đến 1.000 đơn; 1 ≤ consumer ≤ 8; 1 ≤ capacity ≤ 100; số tiền ≤ 10^9.
