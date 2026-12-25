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

**Composite** cho phép đối xử **một phần tử lẻ và một nhóm như nhau**: cả hai cài **cùng interface**, nhóm thì gọi lại từng con. Hợp với mọi thứ dạng **cây**.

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
3. Coi chừng cây quá sâu và vòng lặp.

## 1. Code trông thế nào?

Giống thùng hàng: hỏi giá một thùng thì thùng cộng giá từng món, món lại có thể là thùng nhỏ hơn.

```java
sealed interface PriceRule permits Discount, RuleGroup { Money apply(Money p); }
record Discount(int pct) implements PriceRule {                 // lá
    public Money apply(Money p) { return p.minusPercent(pct); } }
record RuleGroup(List<PriceRule> rules) implements PriceRule {  // nhóm
    public Money apply(Money p) { for (var r : rules) p = r.apply(p); return p; } }
```

## 2. Gặp ở đâu trong backend?

- **Danh mục, menu**: đếm sản phẩm, vẽ cây.
- **Nhóm quyền**: quyền của nhóm = quyền riêng + quyền các nhóm con.
- **Luật giá, luật validate**: ghép luật nhỏ thành luật lớn.
- **Spring**: `CompositeCacheManager` gom nhiều cache manager thành một.

## 3. Bẫy đệ quy là gì?

- **Vòng lặp**: nhóm `ADMIN` chứa `EDITOR`, `EDITOR` lại chứa `ADMIN` → đệ quy vô hạn, `StackOverflowError`. Chặn khi thêm con, hoặc giữ tập `visited` khi duyệt.
- **Quá sâu**: cây do người dùng tạo có thể rất sâu; giới hạn độ sâu hoặc duyệt bằng vòng lặp với `Deque`.

## Câu hỏi nối tiếp

- **Cây nằm trong DB thì sao?** Đừng lazy load từng tầng (N+1); tải cả cây một lần bằng `WITH RECURSIVE` rồi dựng trong bộ nhớ.
- **`add()` đặt ở đâu?** Chỉ ở nhóm, để lá không có method vô nghĩa.
- **Bẫy:** "Composite là dùng lại code bằng kế thừa." Nó là composition: nhóm giữ tham chiếu tới con.
