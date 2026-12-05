API giới hạn mỗi user tối đa L request trong W giây, ví dụ 5 request mỗi 60 giây.

**Yêu cầu**

Request của user lúc t (giây) được cho qua khi user đó có ít hơn L request **đã được cho qua** với thời điểm trong `(t − W, t]`; request bị chặn không được tính.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là `L W`; mỗi dòng sau là `T USER`, T là thời điểm nguyên, không giảm theo thứ tự dòng.
- Đầu ra: mỗi request in `T USER ALLOW` hoặc `T USER DENY`.

**Giới hạn**

- 1 ≤ L ≤ 1000; 1 ≤ W ≤ 86400; 0 ≤ T ≤ 10^9; tối đa 10.000 dòng.
