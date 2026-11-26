---
title: "Template Method là gì, khác Strategy ở đâu? Hook method là gì?"
level: junior
access: free
order: 210
tags: [template-method, behavioral-pattern, inheritance]
posts: [template-method-va-composition]
related: [strategy-pattern-spring, composition-over-inheritance, abstract-class-vs-interface]
---

## Trả lời ngắn

Template Method: lớp cha định nghĩa khung thuật toán cố định (thứ tự các bước) trong một method `final`, lớp con override một số bước. Strategy: thay cả thuật toán bằng một object khác qua interface. Khác biệt cốt lõi: Template Method dùng kế thừa, chọn lúc compile; Strategy dùng composition, đổi lúc runtime. Hook method là bước có implementation mặc định (thường rỗng) mà lớp con *có thể* override, khác bước `abstract` mà lớp con *bắt buộc* cài.

## Giải thích sâu

```java
public abstract class ImportJob {
    public final void run(Path file) {          // template: final
        var rows = parse(file);                 // bước abstract
        validate(rows);
        beforeSave(rows);                       // hook
        save(rows);
    }
    protected abstract List<Row> parse(Path file);
    protected void validate(List<Row> rows) { /* mặc định chung */ }
    protected void beforeSave(List<Row> rows) {} // hook rỗng
    protected abstract void save(List<Row> rows);
}
```

### Vì sao template method phải `final`
Nếu lớp con override được `run()`, nó có thể bỏ qua `validate` hoặc đổi thứ tự — phá đúng cái bất biến mà pattern muốn giữ. Các bước nên `protected` để không bị gọi lẻ từ bên ngoài.

### So sánh
| | Template Method | Strategy |
|---|---|---|
| Cơ chế | Kế thừa | Composition |
| Đổi khi | Compile | Runtime, theo cấu hình |
| Phạm vi đổi | Từng bước | Cả thuật toán |
| Test | Phải dựng lớp con | Mock/fake từng strategy |

Trong Spring: `JdbcTemplate`, `RestTemplate` thực ra là Template Method dạng **callback** — khung (mở connection, xử lý lỗi, đóng) cố định, bạn truyền `RowMapper` vào như một strategy. Đây là cách kết hợp tốt cả hai.

## Mẹo trả lời / Câu hỏi nối tiếp

- Khi các bước biến thiên độc lập (nguồn × định dạng), Template Method nhân số lớp; chuyển sang composition.
- Không gọi method abstract/hook từ constructor của lớp cha.
- Ví dụ JDK: `AbstractList.get` (bước) với `iterator()` dựng sẵn, `HttpServlet.service` gọi `doGet`/`doPost`.
- **Hiểu lầm thường gặp:** "`@Transactional` trên một bước trong template sẽ có hiệu lực". Gọi nội bộ qua `this` không đi qua proxy nên annotation bị bỏ qua.
