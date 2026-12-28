---
title: "Java truyền tham trị hay truyền tham chiếu?"
level: junior
access: pro
order: 250
subtopic: types-operators
tags: [methods, memory]
posts: [java-co-ban-phan-2, pet-project-thuc-hanh-phan-2]
related: [java-stack-vs-heap-memory, java-immutable-class-design]
quiz:
  question: "`void reset(List<String> l) { l = new ArrayList<>(); }`. `names` đang là `[x]`, gọi `reset(names)` xong thì `names` là gì?"
  options:
    - "Vẫn `[x]`: method chỉ gán lại bản copy của tham chiếu"
    - "Rỗng, vì object được truyền theo tham chiếu"
    - "`null`, vì tham chiếu cũ đã bị method thay thế"
    - "Lỗi biên dịch: không được gán lại tham số"
  answer: 0
  why: "Java luôn pass-by-value; với object, giá trị được copy là tham chiếu. Gán lại tham số chỉ đổi ô nhớ của method, caller không thấy; sửa nội dung (`l.add`) thì caller mới thấy."
  wrong:
    - "Java chỉ copy tham chiếu vào method; gán lại bản copy đó không đụng tới biến `names` của caller."
    - "Method không với tới biến của caller, nên `names` vẫn trỏ list cũ; mà method cũng không gán `null` nào."
    - "Tham số gán lại được như biến cục bộ, trừ khi khai báo `final`."
---

## Trả lời ngắn

Java luôn truyền tham trị: method nhận bản copy của giá trị. Với object, giá trị được copy là địa chỉ của nó.

```mermaid
flowchart TD
  N["names: ô nhớ của caller"] -->|"cùng địa chỉ"| H["ArrayList trên heap"]
  P["list: ô nhớ của method"] -->|"cùng địa chỉ"| H
  P -->|"list = new ArrayList"| X["ArrayList mới<br/>caller không thấy"]
```

**3 ý phải nói:**

1. Sửa nội dung object: caller thấy.
2. Gán tham số sang object khác: caller không thấy.
3. Vì vậy không viết được hàm `swap(a, b)`.

## 1. Sửa object khác với gán lại tham số

`mutate` thêm được `"x"` vào `names`. `reassign` nhận đúng list đó, gán hẳn một list mới, vậy mà `names` không đổi.

```java
static void mutate(List<String> l) { l.add("x"); }
static void reassign(List<String> l) { l = new ArrayList<>(); }
List<String> names = new ArrayList<>();
mutate(names);    // [x]
reassign(names);  // vẫn [x]
```

Phỏng vấn thì viết đoạn này ra giấy là đủ chứng minh. Nếu Java truyền tham chiếu, dòng cuối phải cho list rỗng.

## 2. Java copy địa chỉ của object vào tham số

Lúc gọi method, Java chép địa chỉ đang nằm trong `names` sang tham số `l`. Từ đây có hai ô nhớ riêng, cùng trỏ tới một `ArrayList` trên heap.

`l.add("x")` đi theo địa chỉ, sửa đúng cái list mà `names` cũng trỏ tới. Còn `l = new ArrayList<>()` chỉ ghi địa chỉ mới vào ô của `l`. Method chạy xong, ô đó mất, và `names` chưa hề bị đụng tới.

## 3. Vì sao Java không viết được hàm `swap`

Trong C++, tham số khai `int&` chính là biến của nơi gọi, gán vào nó thì bên ngoài đổi theo. Java không có kiểu tham số như vậy, nên `swap(a, b)` chỉ đổi chỗ hai bản copy rồi bỏ đi. Muốn đưa giá trị mới ra ngoài thì `return` nó và để nơi gọi tự gán.

## Câu hỏi nối tiếp

- **Truyền `String` rồi "sửa" trong method thì sao?** `String` không sửa được, mọi thay đổi tạo chuỗi mới, nên biến của caller giữ nguyên.
- **Trả lời gọn trong một câu?** "Java truyền tham trị; với object, giá trị đó là địa chỉ."
- **Bẫy:** Nhiều người thấy `l.add` có tác dụng liền kết luận object truyền theo tham chiếu. Người phỏng vấn chỉ cần hỏi tiếp về `reassign` là thấy ngay câu đó sai.
