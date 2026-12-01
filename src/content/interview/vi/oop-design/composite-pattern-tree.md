---
title: "Composite pattern là gì, dùng cho cấu trúc cây thế nào và có bẫy gì?"
level: mid
access: free
order: 440
subtopic: structural-patterns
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
---

## Trả lời ngắn

**Composite** cho phép đối xử **một phần tử lẻ và một nhóm phần tử như nhau**: cả hai cài **cùng interface**, nhóm thì gọi lại từng con. Hợp với mọi thứ có dạng **cây**: menu/danh mục, nhóm quyền, luật giá, file/thư mục.

```mermaid
flowchart TD
  R["Category: Điện tử"] --> A["Category: Điện thoại"]
  R --> B["Product: Tai nghe"]
  A --> C["Product: iPhone"]
  A --> D["Product: Galaxy"]
```

**3 ý phải nói:**

1. Một interface chung (`Component`), hai loại cài: **Leaf** (lá) và **Composite** (giữ danh sách con, gọi đệ quy).
2. Người gọi **không cần `instanceof`**: `root.price()` hay `group.permissions()` chạy đúng cho cả lá lẫn nhóm.
3. Bẫy: **method quản lý con trên lá**, **đệ quy quá sâu** (tràn stack), **vòng lặp** (con chứa lại cha).

## 1. Code trông thế nào?

```java
sealed interface PriceRule permits Discount, RuleGroup {
    Money apply(Money price);
}
record Discount(int percent) implements PriceRule {          // Leaf
    public Money apply(Money p) { return p.minusPercent(percent); }
}
record RuleGroup(List<PriceRule> rules) implements PriceRule { // Composite
    public Money apply(Money p) {
        for (var r : rules) p = r.apply(p);                  // gọi từng con
        return p;
    }
}
```

`new RuleGroup(List.of(new Discount(10), vipRules)).apply(price)`: nhóm lồng nhóm bao nhiêu tầng cũng được.

## 2. Gặp ở đâu trong backend?

- **Danh mục / menu**: đếm sản phẩm, render cây.
- **Nhóm quyền**: quyền của nhóm = quyền riêng + quyền của các nhóm con.
- **Luật giá, luật validate**: ghép luật nhỏ thành luật lớn.
- **Spring**: `CompositeCacheManager`, `CompositePropertySource` gom nhiều nguồn thành một.
- **JDK**: Swing `Container` chứa các `Component`.

## 3. Đặt `add()`/`remove()` ở đâu?

| Cách | Ưu | Nhược |
|---|---|---|
| Trong interface chung | người gọi coi mọi node như nhau | lá phải ném `UnsupportedOperationException` |
| Chỉ ở Composite | lá không có method vô nghĩa, lỗi bắt lúc biên dịch | phải biết node là nhóm mới thêm con được |

Ở code nghiệp vụ, chọn cách thứ hai: an toàn hơn và rõ hơn.

## 4. Đệ quy sâu và vòng lặp xử lý sao?

- **Quá sâu**: cây do người dùng tạo (thư mục, comment lồng nhau) có thể sâu hàng chục nghìn tầng → `StackOverflowError`. Giới hạn độ sâu hoặc duyệt bằng vòng lặp với `Deque` làm stack.
- **Vòng lặp**: `A` chứa `B`, `B` chứa `A` → đệ quy vô hạn. Kiểm khi thêm con (con không được là tổ tiên) hoặc giữ tập `visited` khi duyệt.

## Câu hỏi nối tiếp

- **Cây nằm trong DB thì sao?** Đừng đệ quy gọi lazy load từng tầng (N+1); tải cả cây một lần bằng `WITH RECURSIVE` hoặc cột `path`, rồi dựng cây trong bộ nhớ.
- **Composite khác Decorator?** Cùng kiểu bọc; Decorator bọc **một** object để thêm hành vi, Composite giữ **nhiều** con để gộp kết quả.
- **Bẫy:** "Composite là để tái dùng code bằng kế thừa." Nó là **composition**: nhóm giữ tham chiếu tới con, không kế thừa từ con.
