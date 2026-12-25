---
title: "Đo và giảm độ phức tạp của code thế nào? DRY có phải lúc nào cũng đúng?"
level: mid
access: pro
order: 620
subtopic: clean-code
tier: extended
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
  wrong:
    - "DRY nói về tri thức bị lặp. Hai quy tắc này thuộc hai team, chỉ tình cờ giống nhau lúc này."
    - "Cờ boolean là dấu hiệu hai luồng đã khác nhau; mỗi lần một team đổi luật, hàm chung lại thêm nhánh."
    - "Kế thừa còn buộc chặt hơn gộp hàm: sửa lớp cha cho team này là đổi luôn hành vi của team kia."
---

## Trả lời ngắn

Code phức tạp khi **sửa một ý phải sửa nhiều chỗ** hoặc **phải nhớ quá nhiều** mới hiểu. **DRY áp cho tri thức bị lặp**, không cho code chỉ **trông giống nhau**.

```mermaid
flowchart TD
  D["Hai đoạn code giống nhau"] --> Q["Đổi vì cùng<br/>một lý do?"]
  Q -->|"Có: cùng tri thức"| G["Gộp lại, DRY"]
  Q -->|"Không"| K["Giữ trùng lặp"]
```

**3 ý phải nói:**

1. Đo bằng cyclomatic và cognitive complexity.
2. Chỉ gộp code đổi vì cùng lý do.
3. Trùng lặp rẻ hơn trừu tượng sai.

## 1. Đo độ phức tạp thế nào?

| Chỉ số | Đo gì | Dùng cho |
|---|---|---|
| Cyclomatic | số nhánh (+1 mỗi `if`, `case`, `&&`) | ước lượng số test cần |
| Cognitive | độ khó đọc, phạt `if` lồng nhau | ngưỡng review (Sonar mặc định 15/hàm) |

Ưu tiên refactor chỗ **vừa phức tạp vừa hay bị sửa** (xem lịch sử commit), đừng biến chỉ số thành KPI.

## 2. DRY sai ở đâu?

Giống hai đứa trẻ mặc đồng phục giống nhau: nhìn giống nhưng là hai người, lớn lên sẽ khác.

```java
void validateCustomerEmail(String e) { ... }   // hôm nay giống hệt nhau
void validateSupplierEmail(String e) { ... }   // nhưng do hai bộ phận khác quyết định
```

Gộp sớm sẽ sinh tham số `boolean isSupplier` và `if` bên trong: coupling sai.

## 3. Khi nào mới gộp?

- **Rule of three**: đợi lần lặp thứ ba **và** chắc cùng lý do thay đổi.
- **Trong test**: lặp lại cho mỗi test tự đọc hiểu thường tốt hơn DRY.

## Câu hỏi nối tiếp

- **Dấu hiệu đã gộp sai?** Cờ boolean truyền vào, `if` theo loại đối tượng ngày càng nhiều.
- **Giảm độ phức tạp thế nào?** Module có interface nhỏ giấu nhiều logic; xử lý lỗi ở một chỗ.
- **Bẫy:** "DRY là không bao giờ có hai dòng code giống nhau." DRY nói mỗi mẩu tri thức chỉ có một nguồn.
