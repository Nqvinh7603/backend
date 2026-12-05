Sơ đồ kho rộng tới 1000 × 1000 ô; một số hình chữ nhật là vách, phần còn lại là sàn cho xe đẩy.

**Yêu cầu**

Với mỗi ô xuất phát, đếm số ô sàn xe đẩy đến được, đi giữa hai ô sàn chung cạnh (lên, xuống, trái, phải).

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu `R C K`; K dòng sau là vách `r1 c1 r2 c2` (mọi ô có `r1 ≤ r ≤ r2`, `c1 ≤ c ≤ c2` là vách, đánh số từ 0); mỗi dòng còn lại là câu hỏi `r c`.
- Đầu ra: mỗi câu hỏi in `area N`, N tính cả ô xuất phát; ô xuất phát là vách thì N = 0.

**Giới hạn**

- 1 ≤ R, C ≤ 1000; 0 ≤ K ≤ 100; tối đa 5 câu hỏi.
