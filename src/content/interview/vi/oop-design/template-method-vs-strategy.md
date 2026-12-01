---
title: "Template Method là gì, khác Strategy ở đâu? Hook method là gì?"
level: junior
access: free
order: 420
subtopic: structural-behavioral-patterns
tags: [template-method, behavioral-pattern, inheritance]
posts: [template-method-va-composition]
related: [strategy-pattern-spring, composition-over-inheritance, abstract-class-vs-interface]
quiz:
  question: "Trong Template Method, vì sao method khung thường được khai báo `final`?"
  options:
    - "Để JVM inline method cho chạy nhanh hơn"
    - "Để buộc lớp con phải override mọi bước"
    - "Để lớp con không đổi được thứ tự, chỉ điền từng bước"
    - "Để đổi được thuật toán lúc runtime như Strategy"
  answer: 2
  why: "Khung `final` giữ thứ tự cố định; lớp con chỉ điền bước abstract và có thể override hook tuỳ chọn. Đổi cả thuật toán lúc runtime là Strategy, không phải Template Method."
---

## Trả lời ngắn

**Template Method**: lớp cha giữ **khung thuật toán cố định** trong method **`final`**, lớp con **override một số bước** (kế thừa, chọn lúc compile). **Strategy**: **thay cả thuật toán** bằng object khác qua interface (composition, đổi lúc runtime).

```mermaid
flowchart TD
  T["process: final<br/>khung cố định"] --> A["Bước abstract:<br/>lớp con bắt buộc cài"]
  T --> H["Hook: có mặc định,<br/>lớp con có thể override"]
  S["Strategy"] -->|"đổi lúc runtime"| X["Cả thuật toán"]
```

**3 ý phải nói:**

1. Template Method: khung **`final`** để lớp con không đổi được thứ tự; lớp con **chỉ điền bước**.
2. **Hook** là bước tuỳ chọn có mặc định (thường rỗng); bước **abstract** là bắt buộc.
3. Strategy **thay cả thuật toán lúc runtime**; Spring template (`JdbcTemplate`…) = **khung cố định + callback như strategy**.

## 1. Template Method trông thế nào?

```java
public abstract class ImportJob {
    public final void run(Path file) {            // template: final
        var rows = parse(file);                   // bước abstract
        validate(rows);
        beforeSave(rows);                         // hook
        save(rows);
    }
    protected abstract List<Row> parse(Path file);
    protected void validate(List<Row> rows) { /* mặc định chung */ }
    protected void beforeSave(List<Row> rows) {}  // hook rỗng
    protected abstract void save(List<Row> rows);
}
```

## 2. Vì sao template method phải `final`?

- Lớp con override được `run()` thì có thể **bỏ qua `validate`** hoặc **đổi thứ tự**: phá đúng bất biến mà pattern muốn giữ.
- Các bước nên **`protected`** để không bị gọi lẻ từ bên ngoài.

## 3. Template Method khác Strategy ở đâu?

| Tiêu chí | Template Method | Strategy |
|---|---|---|
| Cơ chế | kế thừa | composition |
| Đổi khi | compile | runtime, theo cấu hình |
| Phạm vi đổi | từng bước | cả thuật toán |
| Test | phải dựng lớp con | mock/fake từng strategy |

## 4. Spring kết hợp hai cái thế nào?

`JdbcTemplate`, `RestTemplate` là Template Method dạng **callback**: khung (mở connection, xử lý lỗi, đóng) cố định, bạn **truyền `RowMapper` vào như một strategy**. Cách kết hợp tốt cả hai.

## Câu hỏi nối tiếp

- **Khi nào bỏ Template Method?** Các bước biến thiên độc lập (nguồn × định dạng) làm số lớp nhân lên; chuyển sang composition.
- **Ví dụ trong JDK?** `AbstractList` (bước `get` + `iterator()` dựng sẵn), `HttpServlet.service` gọi `doGet`/`doPost`.
- **Gọi hook từ constructor được không?** Không; constructor cha không được gọi method abstract/hook.
- **Bẫy:** "`@Transactional` trên một bước của template sẽ có hiệu lực." Gọi nội bộ qua `this` không đi qua proxy nên annotation bị bỏ qua.
