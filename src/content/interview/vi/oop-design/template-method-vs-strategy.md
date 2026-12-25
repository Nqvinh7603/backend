---
title: "Template Method là gì, khác Strategy ở đâu? Hook method là gì?"
level: junior
access: pro
order: 520
subtopic: behavioral-patterns
tier: extended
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
  wrong:
    - "JIT tự inline được cả method không `final`. `final` ở đây là quyết định thiết kế, không phải tối ưu."
    - "Buộc override là việc của `abstract` trên từng bước. `final` làm điều ngược lại: cấm override method khung."
    - "`final` làm khung cứng hơn chứ không linh hoạt hơn. Đổi thuật toán lúc chạy là Strategy."
---

## Trả lời ngắn

**Template Method**: lớp cha giữ **khung thuật toán cố định** trong method **`final`**, lớp con **điền từng bước**. **Strategy**: **thay cả thuật toán** bằng object khác lúc chạy.

```mermaid
flowchart TD
  T["process: final<br/>khung cố định"] --> A["Bước abstract:<br/>lớp con bắt buộc cài"]
  T --> H["Hook: có mặc định,<br/>lớp con có thể override"]
  S["Strategy"] -->|"đổi lúc runtime"| X["Cả thuật toán"]
```

**3 ý phải nói:**

1. Khung `final` giữ thứ tự cố định.
2. Hook là bước tuỳ chọn có mặc định.
3. Strategy thay cả thuật toán lúc chạy.

## 1. Template Method trông thế nào?

Giống công thức nấu phở: các bước ninh xương, trụng bánh, chan nước là cố định; mỗi quán chỉ đổi gia vị ở từng bước.

```java
public abstract class ImportJob {
    public final void run(Path file) {   // khung: final
        var rows = parse(file);          // bước abstract: bắt buộc
        beforeSave(rows);                // hook: tuỳ chọn
        save(rows);
    }
    protected abstract List<Row> parse(Path file);
    protected void beforeSave(List<Row> rows) {}   // hook rỗng
    protected abstract void save(List<Row> rows);
}
```

`run()` là `final` để lớp con không bỏ được bước hay đổi thứ tự.

## 2. Khác Strategy ở đâu?

| Tiêu chí | Template Method | Strategy |
|---|---|---|
| Cơ chế | kế thừa | composition |
| Đổi khi | compile | runtime |
| Phạm vi đổi | từng bước | cả thuật toán |
| Test | phải dựng lớp con | mock từng strategy |

## 3. Spring kết hợp hai cái thế nào?

`JdbcTemplate` là khung cố định (mở connection, xử lý lỗi, đóng), còn bạn **truyền `RowMapper` vào như một strategy**.

## Câu hỏi nối tiếp

- **Khi nào bỏ Template Method?** Các bước biến thiên độc lập (nguồn × định dạng) làm số lớp nhân lên; chuyển sang composition.
- **Ví dụ trong JDK?** `InputStream.read(byte[])` gọi `read()` trừu tượng. Ở Servlet API: `HttpServlet.service` gọi `doGet`, `doPost`.
- **Bẫy:** "`@Transactional` trên một bước của template sẽ có hiệu lực." Gọi nội bộ qua `this` không qua proxy nên bị bỏ qua.
