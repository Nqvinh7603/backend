---
title: "Đo và giảm độ phức tạp của code thế nào? DRY có phải lúc nào cũng đúng?"
level: mid
access: pro
order: 250
tags: [clean-code, complexity, dry]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [clean-code-naming-and-functions, srp-and-interface-segregation, refactoring-legacy-code-safely]
---

## Trả lời ngắn

Theo Ousterhout, độ phức tạp lộ ra qua ba triệu chứng: change amplification (sửa một ý phải sửa nhiều chỗ), cognitive load (phải biết nhiều thứ mới sửa được), unknown unknowns (không biết phải sửa ở đâu). Về chỉ số: cyclomatic complexity đếm số đường đi (liên quan số test cần), cognitive complexity đo độ khó đọc (phạt lồng nhau). DRY đúng với *tri thức* bị lặp, không phải với code *trông giống nhau*: gộp hai đoạn giống nhau nhưng thay đổi vì lý do khác nhau tạo coupling sai.

## Giải thích sâu

### Cyclomatic vs cognitive complexity
| | Cyclomatic | Cognitive (SonarSource) |
|---|---|---|
| Đo | Số nhánh độc lập (+1 mỗi `if`, `case`, `&&`) | Độ khó hiểu với người đọc |
| Lồng nhau | Không phạt | Phạt tăng theo độ sâu |
| `switch` 10 case phẳng | 10 | Thấp (+1) |
| Dùng cho | Ước lượng số test tối thiểu | Ngưỡng review (Sonar mặc định 15/hàm) |

Dùng như tín hiệu trong CI và để ưu tiên refactor (vùng phức tạp cao *và* hay thay đổi theo git log — hotspot), không như KPI cứng để "hack" điểm.

### DRY không phải lúc nào cũng đúng
```java
// Hai đoạn validate giống hệt hôm nay
void validateCustomerEmail(String e) { ... }
void validateSupplierEmail(String e) { ... }
```
Nếu quy tắc email khách hàng và nhà cung cấp do hai bộ phận khác nhau quyết định, chúng sẽ tách ra; gộp sớm thành một hàm sẽ sinh ra tham số `boolean isSupplier` và `if` bên trong. "Duplication is far cheaper than the wrong abstraction" (Sandi Metz). Quy tắc thực dụng: rule of three — đợi lần lặp thứ ba và chắc chắn cùng lý do thay đổi rồi mới trừu tượng hoá. Trong test, lặp lại để mỗi test tự đọc hiểu (DAMP) thường tốt hơn DRY.

### Giảm độ phức tạp
Module *sâu*: interface nhỏ giấu nhiều logic; giấu thông tin (đổi DB không lan ra ngoài); xử lý lỗi ở một chỗ hoặc định nghĩa lỗi biến mất (`remove` trên key không tồn tại thì không ném).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu được ví dụ thật bạn đã gộp sai rồi phải tách lại.
- Senior: chỉ số là ngưỡng cảnh báo trong CI, không phải mục tiêu; kết hợp với tần suất thay đổi.
- Hay hỏi tiếp: shallow module là gì? Class/method có interface gần phức tạp bằng implementation (pass-through method).
- **Hiểu lầm thường gặp:** "DRY nghĩa là không bao giờ có hai dòng code giống nhau". DRY nói về mỗi mẩu tri thức có một nguồn duy nhất.
