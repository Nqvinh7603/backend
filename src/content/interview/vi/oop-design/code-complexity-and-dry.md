---
title: "Đo và giảm độ phức tạp của code thế nào? DRY có phải lúc nào cũng đúng?"
level: mid
access: pro
order: 620
subtopic: clean-code
tags: [clean-code, complexity, dry]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [clean-code-naming-and-functions, srp-and-interface-segregation, refactoring-legacy-code-safely]
quiz:
  question: "Hai hàm validate cho đặt hàng và hoàn tiền trông giống hệt nhau, nhưng quy tắc do hai team khác nhau quyết định. Nên làm gì?"
  options:
    - "Gộp ngay thành một hàm chung vì DRY"
    - "Gộp lại và thêm cờ boolean cho chỗ khác nhau sau này"
    - "Để riêng: chúng đổi vì lý do khác nhau, gộp là coupling sai"
    - "Chuyển cả hai vào một lớp cha để kế thừa dùng chung"
  answer: 2
  why: "DRY áp cho tri thức bị lặp, không cho code chỉ trông giống nhau. Gộp code đổi vì lý do khác nhau tạo coupling sai; trùng lặp rẻ hơn trừu tượng sai."
---

## Trả lời ngắn

Độ phức tạp lộ qua ba triệu chứng: **change amplification**, **cognitive load**, **unknown unknowns** (Ousterhout). **DRY áp cho tri thức bị lặp**, không cho code chỉ **trông giống nhau**.

```mermaid
flowchart TD
  D["Hai đoạn code giống nhau"] --> Q["Đổi vì cùng<br/>một lý do?"]
  Q -->|"Có: cùng tri thức"| G["Gộp lại, DRY"]
  Q -->|"Không"| K["Giữ trùng lặp"]
```

**3 ý phải nói:**

1. Ba triệu chứng: **change amplification** (sửa một ý, nhiều chỗ), **cognitive load**, **unknown unknowns** (không biết sửa ở đâu).
2. **Cyclomatic** đếm số đường đi (số test cần); **cognitive** đo độ khó đọc; chỉ số là tín hiệu, xét cùng **tần suất thay đổi**.
3. Gộp code đổi vì lý do khác nhau tạo **coupling sai**; **trùng lặp rẻ hơn trừu tượng sai**.

## 1. Cyclomatic khác cognitive complexity thế nào?

| Tiêu chí | Cyclomatic | Cognitive (SonarSource) |
|---|---|---|
| Đo | số nhánh độc lập (+1 mỗi `if`, `case`, `&&`) | độ khó hiểu với người đọc |
| Lồng nhau | không phạt | phạt tăng theo độ sâu |
| `switch` 10 case phẳng | 10 | thấp (+1) |
| Dùng cho | ước lượng số test tối thiểu | ngưỡng review (Sonar mặc định 15/hàm) |

Dùng như **tín hiệu trong CI** và để **ưu tiên refactor hotspot** (vùng phức tạp cao **và** hay thay đổi theo git log), không phải KPI cứng để "hack" điểm.

## 2. DRY sai ở đâu?

```java
void validateCustomerEmail(String e) { ... }   // hai đoạn giống hệt hôm nay
void validateSupplierEmail(String e) { ... }
```

- Nếu quy tắc email khách và nhà cung cấp **do hai bộ phận khác nhau quyết định**, chúng sẽ tách ra.
- Gộp sớm thành một hàm sẽ sinh tham số `boolean isSupplier` và `if` bên trong.
- "Duplication is far cheaper than the wrong abstraction" (Sandi Metz).

## 3. Khi nào mới trừu tượng hoá?

- **Rule of three**: đợi lần lặp thứ ba **và** chắc chắn cùng lý do thay đổi.
- **Trong test**: lặp lại để mỗi test tự đọc hiểu (DAMP) thường tốt hơn DRY.

## 4. Giảm độ phức tạp thế nào?

- **Module sâu**: interface nhỏ giấu nhiều logic.
- **Giấu thông tin**: đổi DB không lan ra ngoài.
- **Xử lý lỗi ở một chỗ**, hoặc **định nghĩa để lỗi biến mất** (`remove` trên key không tồn tại thì không ném).

## Câu hỏi nối tiếp

- **Shallow module là gì?** Class/method có interface gần phức tạp bằng implementation (pass-through method).
- **Kể ví dụ thật?** Một lần gộp sai rồi phải tách lại, và dấu hiệu nhận ra (cờ boolean, `if` theo loại).
- **Bẫy:** "DRY là không bao giờ có hai dòng code giống nhau." DRY nói mỗi mẩu tri thức có một nguồn duy nhất.
