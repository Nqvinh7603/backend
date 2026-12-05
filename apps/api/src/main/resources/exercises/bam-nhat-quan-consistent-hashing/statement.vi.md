Cụm cache có 50 node; thêm hoặc bỏ một node chỉ được chuyển chủ một phần nhỏ key.

**Yêu cầu**

Viết `HashRing`: vòng băm nhất quán (consistent hashing) chia key cho các node. Hàm `hash(s)` (CRC32 của chuỗi UTF-8, giá trị trong `[0, 2^32)`) đã có sẵn.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là V (số node ảo mỗi node). Mỗi dòng sau là một lệnh: `add NODE` (thêm node chưa có), `remove NODE` (bỏ node đang có) hoặc `get KEY`.
- Đầu ra: mỗi `get` in `KEY -> NODE`, hoặc `KEY -> none` khi vòng rỗng.
- Mỗi node đặt V điểm tại `hash(node + "#" + i)`, i = 0 … V − 1.
- Key `k` thuộc node có điểm đầu tiên ở vị trí ≥ `hash(k)`; không có thì quay về điểm nhỏ nhất.

**Giới hạn**

- 1 ≤ V ≤ 200; tối đa 2000 lệnh, tối đa 50 node.
- Không có hai điểm trùng vị trí.
