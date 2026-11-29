---
title: "Template Method là gì, khác Strategy ở đâu? Hook method là gì?"
level: junior
access: free
order: 420
subtopic: structural-behavioral-patterns
tags: [template-method, behavioral-pattern, inheritance]
posts: [template-method-va-composition]
related: [strategy-pattern-spring, composition-over-inheritance, abstract-class-vs-interface]
---

## Trả lời ngắn

**Template Method**: lớp cha định nghĩa **khung thuật toán cố định** (thứ tự các bước) trong một method **`final`**, lớp con **override một số bước**. **Strategy**: **thay cả thuật toán** bằng một object khác qua interface. Khác biệt cốt lõi: Template Method dùng **kế thừa, chọn lúc compile**; Strategy dùng **composition, đổi lúc runtime**. **Hook method** là bước có implementation mặc định (thường rỗng) mà lớp con **có thể** override, khác bước `abstract` lớp con **bắt buộc** cài.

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

## Tóm tắt

- Template Method: khung cố định `final`, lớp con điền bước.
- Hook: bước tuỳ chọn có mặc định; abstract: bước bắt buộc.
- Strategy: thay cả thuật toán lúc runtime.
- Spring template = khung cố định + callback như strategy.

## Câu hỏi nối tiếp

- **Khi nào bỏ Template Method?** Các bước biến thiên độc lập (nguồn × định dạng) làm số lớp nhân lên; chuyển sang composition.
- **Ví dụ trong JDK?** `AbstractList` (bước `get` + `iterator()` dựng sẵn), `HttpServlet.service` gọi `doGet`/`doPost`.
- **Gọi hook từ constructor được không?** Không; constructor cha không được gọi method abstract/hook.
- **Bẫy:** "`@Transactional` trên một bước của template sẽ có hiệu lực." Gọi nội bộ qua `this` không đi qua proxy nên annotation bị bỏ qua.
