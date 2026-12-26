Sau một đêm có 1.000 dòng log lỗi, bạn muốn biết từ nào lặp nhiều nhất để đoán nguyên nhân.

**Yêu cầu**

Viết `topWords(lines, k)`: đếm từ và trả về K từ xuất hiện nhiều nhất.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là K. Các dòng sau là log.
- Một **từ** là dãy liền nhau dài nhất gồm chữ cái `a–z`, `A–Z` và chữ số. Mọi ký tự khác, kể cả `_` và `-`, là dấu ngăn: `pool-1` là hai từ.
- Không phân biệt hoa thường; in ra chữ thường.
- Đầu ra: mỗi từ một dòng `TỪ SỐ_LẦN`, nhiều lần đứng trước; bằng nhau thì theo thứ tự chuỗi tăng dần.
- Có ít hơn K từ khác nhau thì in hết. Không có từ nào thì in `empty`.

**Giới hạn**

- 1 ≤ K ≤ 100; tối đa 1.000 dòng, mỗi dòng tối đa 300 ký tự ASCII; có thể có dòng rỗng.
