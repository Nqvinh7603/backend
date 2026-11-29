API giới hạn mỗi user tối đa L request trong W giây. Request của user lúc t (giây) được cho qua khi số request **đã được cho qua** của user đó có thời điểm trong `(t − W, t]` còn ít hơn L; request bị chặn không được tính.

Dòng đầu stdin là `L W` (1 ≤ L ≤ 1000, 1 ≤ W ≤ 86400). Mỗi dòng sau là `T USER`: thời điểm nguyên 0 ≤ T ≤ 10^9, không giảm dần theo thứ tự dòng. Tối đa 10.000 dòng.

Với mỗi request in `T USER ALLOW` hoặc `T USER DENY`.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.
