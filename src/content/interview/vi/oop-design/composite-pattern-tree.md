---
title: "Composite pattern là gì, dùng cho cấu trúc cây thế nào và có bẫy gì?"
level: mid
access: pro
order: 440
subtopic: structural-patterns
tier: extended
tags: [design-pattern, structural, composite, tree]
posts: [design-pattern-qua-refactor]
related: [composition-over-inheritance, strategy-pattern-spring, recursion-base-case-stack-overflow]
quiz:
  question: "Nhóm quyền `ADMIN` chứa `EDITOR`, `EDITOR` lại chứa `ADMIN` do cấu hình nhầm. Gọi `admin.permissions()` theo Composite đệ quy thì sao?"
  options:
    - "Đệ quy vô hạn, cuối cùng ném `StackOverflowError`"
    - "Java tự phát hiện vòng lặp và dừng sau lần duyệt đầu"
    - "Trả về danh sách quyền bị trùng nhưng vẫn chạy xong"
    - "Lỗi biên dịch vì một node không được chứa node cha"
  answer: 0
  why: "Composite đệ quy không tự chống vòng: ADMIN gọi EDITOR, EDITOR gọi lại ADMIN mãi cho tới khi tràn stack. Phải chặn vòng lúc thêm con hoặc dùng tập visited khi duyệt."
  wrong:
    - "Java không theo dõi vòng trong object graph; muốn dừng thì code phải tự giữ tập visited."
    - "Không có điểm dừng: ADMIN gọi EDITOR, EDITOR lại gọi ADMIN, nên method không bao giờ trả về."
    - "Compiler chỉ kiểm tra kiểu; node nào chứa node nào là dữ liệu lúc chạy, compiler không thấy."
---

## Trả lời ngắn

Composite cho phần tử lẻ và nhóm cài cùng một interface. Nhóm gọi lại từng phần tử con, nên code bên ngoài gọi cả cây như gọi một object.

```mermaid
flowchart TD
  R["Category: Điện tử"] --> A["Category: Điện thoại"]
  R --> B["Product: Tai nghe"]
  A --> C["Product: iPhone"]
  A --> D["Product: Galaxy"]
```

**3 ý phải nói:**

1. Lá và nhóm cài cùng một interface.
2. Người gọi không cần `instanceof`.
3. Phải chặn vòng lặp và cây quá sâu.

## 1. Áp hai luật giảm giá cho đơn 100.000 đồng

Đơn 100.000 đồng đi qua một `RuleGroup` gồm giảm 10% rồi giảm 20%. Luật đầu trả 90.000, luật sau nhận 90.000 và trả 72.000. Code tính tiền chỉ gọi `apply` một lần, không cần biết đó là một luật hay cả nhóm.

```java
sealed interface PriceRule permits Discount, RuleGroup { Money apply(Money p); }
record Discount(int pct) implements PriceRule {                 // lá
    public Money apply(Money p) { return p.minusPercent(pct); } }
record RuleGroup(List<PriceRule> rules) implements PriceRule {  // nhóm
    public Money apply(Money p) { for (var r : rules) p = r.apply(p); return p; } }
```

`RuleGroup` cũng là `PriceRule`, nên một nhóm có thể chứa nhóm khác.

## 2. Danh mục, nhóm quyền và `CompositeCacheManager`

Cây danh mục dùng cách này để đếm hàng: mỗi danh mục cộng số sản phẩm của các danh mục con. Quyền của một nhóm cũng gồm quyền riêng và quyền của các nhóm bên trong. Spring có `CompositeCacheManager`, gom nhiều cache manager và hỏi lần lượt từng cái.

## 3. Nhóm chứa vòng gây `StackOverflowError`

Cấu hình nhầm khiến `ADMIN` chứa `EDITOR` và `EDITOR` lại chứa `ADMIN`. Gọi `admin.permissions()` thì hai nhóm gọi nhau mãi cho tới khi tràn stack. Nên kiểm tra vòng lúc thêm nhóm con, và khi duyệt giữ một tập `visited` để bỏ qua nhóm đã gặp.

Cây không có vòng vẫn tràn stack được nếu quá sâu. Với cây do người dùng tạo, hãy giới hạn độ sâu hoặc duyệt bằng vòng lặp và `Deque`.

## Câu hỏi nối tiếp

- **Cây nằm trong DB thì đọc thế nào?** Lấy cả cây bằng một câu `WITH RECURSIVE` rồi dựng trong bộ nhớ. Lazy load từng tầng sẽ gây N+1.
- **Method `add()` đặt ở đâu?** Đặt ở nhóm. Đưa lên interface chung thì lá phải cài một method mà nó không dùng.
- **Bẫy:** Lá và nhóm chung kiểu nên dễ nhầm Composite với kế thừa. Nhóm giữ danh sách con và gọi chúng, đó là composition.
