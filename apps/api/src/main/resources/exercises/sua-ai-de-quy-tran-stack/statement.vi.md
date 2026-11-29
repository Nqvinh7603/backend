Sơ đồ kho là lưới R hàng × C cột. Một số hình chữ nhật là vách, phần còn lại là sàn. Xe đẩy đi được giữa hai ô sàn chung cạnh (lên, xuống, trái, phải).

Dòng đầu stdin là `R C K` (1 ≤ R, C ≤ 1000, 0 ≤ K ≤ 100). K dòng sau là vách `r1 c1 r2 c2`: mọi ô có `r1 ≤ r ≤ r2`, `c1 ≤ c ≤ c2` là vách (đánh số từ 0). Mỗi dòng còn lại là một câu hỏi `r c` (tối đa 5 câu).

Với mỗi câu hỏi in `area N`: số ô sàn xe đẩy đến được từ ô `(r, c)`, tính cả ô đó; ô xuất phát là vách thì N = 0.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.
