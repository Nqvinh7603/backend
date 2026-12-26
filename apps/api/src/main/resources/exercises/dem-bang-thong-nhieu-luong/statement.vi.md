API gateway cộng số byte đã gửi cho từng endpoint. Mỗi request chạy trên một luồng riêng, nên hai luồng có thể ghi cùng lúc.

**Yêu cầu**

Viết `TrafficMeter`: `add` cộng `response.bytes()` vào tổng của endpoint, `total` trả về tổng hiện tại (0 nếu chưa có). Hai luồng gọi `add` cùng lúc, cùng hay khác endpoint, không được mất lần ghi nào.

**Đầu vào / Đầu ra**

- Đầu vào: mỗi dòng một lệnh.
- `one ENDPOINT=BYTES`: một luồng gọi `add`.
- `both E1=B1 E2=B2`: hai luồng gọi `add` cùng lúc.
- Đầu ra: mỗi endpoint đã gặp một dòng `ENDPOINT TOTAL`, theo thứ tự tên tăng dần.
- Phần harness ép hai luồng gặp nhau ở `response.bytes()` và `Endpoint.equals`, nên code thiếu an toàn sẽ sai ở mọi lần chạy. `Endpoint.hashCode` cố ý trả về cùng một số: chậm hơn nhưng vẫn hợp lệ.

**Giới hạn**

- Tối đa 100 lệnh, trong đó tối đa 5 lệnh `both`; tối đa 6 endpoint; 1 ≤ BYTES ≤ 10^12.
