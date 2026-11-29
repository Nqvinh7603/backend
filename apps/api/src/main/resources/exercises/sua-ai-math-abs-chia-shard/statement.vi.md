Dữ liệu user được chia vào N shard. Với username `u`, đặt `h = u.hashCode()` (hash `String` chuẩn của Java). Shard của `u` là `|h| mod N`, trong đó |h| là trị tuyệt đối chính xác (|−2^31| = 2^31).

Dòng đầu stdin là N (1 ≤ N ≤ 1000). Mỗi dòng sau là một username (chữ, số, `_`, `.`, `-`, khoảng trắng; dài 1–40), tối đa 1000 dòng.

Với mỗi username in `username -> shard`. Cuối cùng in một dòng `counts c0 c1 … c(N−1)`: số user mỗi shard.

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.
