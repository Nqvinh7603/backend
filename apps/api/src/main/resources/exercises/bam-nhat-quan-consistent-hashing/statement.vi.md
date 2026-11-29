Viết `HashRing`: vòng băm nhất quán chia key cho các node cache. `hash(s)` là CRC32 của chuỗi UTF-8 (đã có sẵn), giá trị trong `[0, 2^32)`.

- Mỗi node đặt V điểm (node ảo) lên vòng, tại các vị trí `hash(node + "#" + i)` với i = 0 … V − 1.
- Key `k` thuộc node sở hữu điểm đầu tiên có vị trí ≥ `hash(k)`; không có điểm nào như vậy thì quay vòng về điểm nhỏ nhất.
- Test bảo đảm không có hai điểm trùng vị trí.

Dòng đầu stdin là V (1 ≤ V ≤ 200). Mỗi dòng sau là một lệnh (tối đa 2000 lệnh, tối đa 50 node):

- `add NODE`: thêm node (chưa có trên vòng);
- `remove NODE`: bỏ node (đang có trên vòng);
- `get KEY`: in `KEY -> NODE`, hoặc `KEY -> none` khi vòng rỗng.
