Dữ liệu user được chia vào N shard (N tới 1000) theo hash của username.

**Yêu cầu**

Với username `u`, đặt `h = u.hashCode()` (hash `String` chuẩn của Java). Shard của `u` là `Math.floorMod(h, N)`: số dư không âm của h chia N, luôn trong `[0, N)` (ví dụ `Math.floorMod(-7, 10) = 3`).

Code bên dưới do AI viết. Ví dụ chạy đúng, nhưng có test ẩn sai. Tìm lỗi và sửa, giữ nguyên định dạng vào ra.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là N; mỗi dòng sau là một username.
- Đầu ra: mỗi username in `username -> shard`, rồi một dòng `counts c0 c1 … c(N−1)`: số user mỗi shard.

**Giới hạn**

- 1 ≤ N ≤ 1000; tối đa 1000 username.
- Username dài 1–40, gồm chữ, số, `_`, `.`, `-`, khoảng trắng.
