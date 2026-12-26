Trước khi lưu một mẫu cấu hình, cổng quản trị kiểm ngoặc và chỉ đúng chỗ sai để người dùng sửa.

**Yêu cầu**

Viết `check(line)`: kiểm ba loại ngoặc `()`, `[]`, `{}` có đóng mở đúng cặp và đúng thứ tự không. Ký tự khác thì bỏ qua.

**Đầu vào / Đầu ra**

- Đầu vào: dòng đầu là N. N dòng sau, mỗi dòng một mẫu; mẫu có thể là dòng rỗng.
- Đầu ra: mỗi mẫu một dòng. Đúng thì in `ok`; dòng rỗng cũng là `ok`.
- `unexpected P`: P là vị trí của ngoặc đóng đầu tiên không khớp với ngoặc mở gần nhất còn chờ, hoặc không có ngoặc mở nào chờ.
- `unclosed P`: hết dòng mà còn ngoặc chưa đóng; P là vị trí của ngoặc mở **sau cùng** còn chờ.
- Vị trí đếm từ 1. Ngoặc trong dấu nháy vẫn tính như thường.

**Giới hạn**

- 1 ≤ N ≤ 200; mỗi mẫu dài tối đa 20.000 ký tự ASCII.
