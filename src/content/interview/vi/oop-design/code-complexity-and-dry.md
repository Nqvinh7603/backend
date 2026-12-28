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

Đo số nhánh và độ khó đọc, rồi sửa trước chỗ vừa phức tạp vừa hay đổi. DRY chỉ áp dụng khi cùng một quy tắc bị viết lặp.

```mermaid
flowchart TD
  D["Hai đoạn code giống nhau"] --> Q["Đổi vì cùng<br/>một lý do?"]
  Q -->|"Có: cùng tri thức"| G["Gộp lại, DRY"]
  Q -->|"Không"| K["Giữ trùng lặp"]
```

**3 ý phải nói:**

1. Đo bằng cyclomatic và cognitive complexity.
2. Chỉ gộp code thay đổi vì cùng một lý do.
3. Code lặp dễ sửa hơn một abstraction sai.

## 1. Cyclomatic và cognitive chấm điểm `if` lồng nhau

Ba lệnh `if` viết nối tiếp có cyclomatic là 4: bắt đầu từ 1, mỗi nhánh cộng 1. Lồng vào nhau thì vẫn là 4, dù khó đọc hơn. Cognitive thì phân biệt được: nối tiếp là 3 điểm, lồng nhau là 1 + 2 + 3 = 6.

Vì vậy, dùng cyclomatic để ước lượng số test, cognitive để tìm hàm khó đọc. Sonar mặc định cảnh báo khi hàm vượt 15 điểm cognitive.

## 2. Giảm độ phức tạp ở file hay bị sửa

Hàm 30 điểm mà hai năm không ai sửa thì cứ để đó. Xem lịch sử commit để tìm file vừa điểm cao vừa sửa liên tục. Ở đó, `return` sớm để bớt lồng nhau và gom logic liên quan vào một class ít method công khai.

## 3. Hai hàm kiểm email giống nhau của hai bộ phận

```java
void validateCustomerEmail(String e) { ... }   // hôm nay giống hệt nhau
void validateSupplierEmail(String e) { ... }   // nhưng do hai bộ phận khác quyết định
```

Sau khi gộp, bộ phận mua hàng yêu cầu nhà cung cấp dùng email công ty. Hàm chung phải thêm tham số `boolean isSupplier` và một `if`; sửa cho bên này phải test cả bên kia.

Nên đợi lần lặp thứ ba (rule of three), và chỉ gộp khi các chỗ đó đổi vì cùng lý do.

## Câu hỏi nối tiếp

- **Dấu hiệu đã gộp sai?** Hàm chung có ngày càng nhiều cờ boolean và `if` theo loại đối tượng.
- **Có nên DRY trong test không?** Vừa phải. Lặp vài dòng để mỗi test tự đọc hiểu thường tốt hơn.
- **Bẫy:** Thấy code giống nhau là gộp thì sẽ gộp cả quy tắc không liên quan. DRY chỉ yêu cầu mỗi quy tắc có một nơi định nghĩa.
