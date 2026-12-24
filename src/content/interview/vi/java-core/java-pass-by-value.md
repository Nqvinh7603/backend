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

Java **luôn truyền tham trị** (copy giá trị vào method). Với object, thứ được copy là **địa chỉ** của object.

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

## 1. Ví dụ nào chứng minh?

Giống đưa bạn một bản photo địa chỉ nhà: bạn tới sửa nhà thì chủ nhà thấy, nhưng bạn gạch địa chỉ trên tờ photo thì nhà vẫn ở chỗ cũ.

```java
static void mutate(List<String> l) { l.add("x"); }
static void reassign(List<String> l) { l = new ArrayList<>(); }
List<String> names = new ArrayList<>();
mutate(names);    // [x]
reassign(names);  // vẫn [x]
```

## 2. Bên trong chuyện gì xảy ra?

- Biến `names` của caller và tham số `l` là **hai ô nhớ riêng**.
- Cả hai chứa **cùng một địa chỉ** tới một danh sách trên heap.
- `l.add` đi theo địa chỉ, sửa danh sách chung; `l = ...` chỉ đổi ô nhớ của method.

## 3. Khác truyền tham chiếu của C++ ở đâu?

| | Java | C++ `int&` |
|---|---|---|
| Method nhận | bản copy | chính biến của caller |
| Gán lại tham số | caller không thấy | caller thấy |

## Câu hỏi nối tiếp

- **Truyền `String` rồi "sửa" trong method?** `String` không sửa được, mọi thay đổi tạo chuỗi mới, caller không đổi.
- **Trả lời gọn thế nào?** "Java truyền tham trị; với object, giá trị đó là địa chỉ."
- **Bẫy:** "Object được truyền theo tham chiếu." Địa chỉ được truyền theo giá trị, hai điều này khác nhau.
