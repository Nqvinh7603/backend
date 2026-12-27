Thư viện phường làm thẻ ngay tại quầy. Thủ thư chỉ hỏi tên, tuổi và ghi năm làm thẻ, phần còn lại thẻ tự tính.

**Yêu cầu**

Viết thân constructor `LibraryCard(String owner, int age, int year)` để thẻ mới tạo có đủ ba trường `owner`, `maxBooks`, `expiryYear`.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là số thẻ. Mỗi thẻ gồm ba dòng: tên, tuổi, năm làm thẻ.
- Đầu ra: mỗi thẻ một dòng, ví dụ `Lan: 5 cuốn, hết hạn 2028`. Phần in đã có sẵn.
- `maxBooks`: dưới 15 tuổi được mượn 3 cuốn, từ 15 tuổi trở lên được mượn 5 cuốn.
- `expiryYear`: thẻ dùng được 2 năm, nên bằng năm làm thẻ cộng 2.

**Giới hạn**

- 1 đến 10 thẻ; tuổi từ 6 đến 100; năm từ 2000 đến 2100.
