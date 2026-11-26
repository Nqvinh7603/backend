Viết `AccountIndex` bọc `HashMap<AccountId, Long>` (số dư) và xử lý các lệnh trên stdin, mỗi dòng một lệnh:

- `add <id> <balance>`: thêm hoặc ghi đè; không in gì;
- `find <id>`: in số dư, hoặc `missing`;
- `removeEmpty`: xoá mọi tài khoản số dư 0, in `removed <số đã xoá>`;
- `size`: in số tài khoản.

`AccountId` là `record` nên `equals`/`hashCode` có sẵn. Xoá trong khi duyệt bằng `values().removeIf(...)`: vòng `for`-each gọi `map.remove` sẽ ném `ConcurrentModificationException`.

Test ẩn có hơn 40.000 lệnh: tra cứu phải O(1) trung bình.
