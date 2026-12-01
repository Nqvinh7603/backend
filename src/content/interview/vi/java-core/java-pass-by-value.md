---
title: "Java truyền tham trị hay truyền tham chiếu?"
level: junior
access: free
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
---

## Trả lời ngắn

Java **luôn truyền tham trị** (pass-by-value). Với object, thứ được copy là **tham chiếu**, nên method **sửa được nội dung object**, nhưng **gán tham số sang object khác thì biến của caller không đổi**.

```mermaid
flowchart TD
  N["names: ô nhớ của caller"] -->|"cùng địa chỉ"| H["ArrayList trên heap"]
  P["list: ô nhớ của method"] -->|"cùng địa chỉ"| H
  P -->|"list = new ArrayList"| X["ArrayList mới<br/>caller không thấy"]
```

**3 ý phải nói:**

1. Java **chỉ có pass-by-value**; với object, giá trị được copy là **tham chiếu** (địa chỉ).
2. **Sửa nội dung** object qua tham số thì caller thấy; **gán lại tham số** thì caller không thấy.
3. Vì vậy **không viết được `swap(a, b)`** như `int&` của C++; câu gọn: "pass-by-value, và với object thì value là reference".

## 1. Ví dụ nào chứng minh?

```java
static void mutate(List<String> list) { list.add("x"); }
static void reassign(List<String> list) { list = new ArrayList<>(); list.add("y"); }
static void inc(int n) { n++; }

List<String> names = new ArrayList<>();
mutate(names);     // [x] (sửa object chung)
reassign(names);   // vẫn [x] (chỉ đổi ô nhớ của method)
int k = 1; inc(k); // k vẫn 1
```

## 2. Bên trong chuyện gì xảy ra?

- Biến `names` của caller và tham số `list` là **hai ô nhớ riêng trên stack**.
- Cả hai chứa **cùng một địa chỉ** trỏ tới một `ArrayList` trên heap.
- `list.add(...)` đi theo địa chỉ, sửa object chung.
- `list = new ...` chỉ ghi địa chỉ mới vào ô của method.

## 3. Khác pass-by-reference của C++ ở đâu?

| Tiêu chí | Java | C++ `int&` |
|---|---|---|
| Method nhận | bản sao giá trị/tham chiếu | chính biến của caller |
| Gán lại tham số | caller không thấy | caller thấy |
| Viết được `swap(a, b)` | Không | Có |

## 4. Parameter và argument khác gì?

- **Parameter** (tham số): biến khai báo trong chữ ký method, `int n`.
- **Argument** (đối số): giá trị thật truyền vào khi gọi, `inc(k)`.

## Câu hỏi nối tiếp

- **Truyền `String` rồi "sửa" trong method?** `String` bất biến, mọi "sửa" tạo object mới, caller không đổi.
- **Method sửa ngầm object tham số có ổn không?** Side effect (tác dụng phụ) khó lần bug; ưu tiên trả giá trị mới, dùng object bất biến, copy phòng thủ khi nhận collection.
- **Trả lời thế nào cho gọn?** "Pass-by-value, và với object thì value là reference", kèm ví dụ gán lại tham số.
- **Bẫy:** "Object được truyền theo tham chiếu." Tham chiếu được truyền theo giá trị; hai điều này khác nhau.
