---
title: "Java truyền tham trị hay truyền tham chiếu?"
level: junior
access: free
order: 70
tags: [methods, memory]
posts: [java-co-ban-phan-2, pet-project-thuc-hanh-phan-2]
related: [java-stack-vs-heap-memory, java-immutable-class-design]
---

## Trả lời ngắn

Java luôn truyền tham trị (pass-by-value). Với primitive, giá trị được copy là con số; với object, giá trị được copy là tham chiếu (địa chỉ). Vì vậy method sửa được nội dung object mà caller đang trỏ tới, nhưng gán tham số sang object khác thì biến của caller không đổi.

## Giải thích sâu

```java
static void mutate(List<String> list) { list.add("x"); }        // caller thấy "x"
static void reassign(List<String> list) { list = new ArrayList<>(); list.add("y"); } // caller không thấy
static void inc(int n) { n++; }                                // caller không đổi

List<String> names = new ArrayList<>();
mutate(names);    // [x]
reassign(names);  // vẫn [x]
int k = 1; inc(k); // k vẫn 1
```

Hình dung: biến `names` trong caller và tham số `list` là hai ô nhớ riêng trên stack, cùng chứa một địa chỉ trỏ tới một object `ArrayList` trên heap. `list.add` đi theo địa chỉ để sửa object chung; `list = new ...` chỉ ghi địa chỉ mới vào ô của method.

Hệ quả: không viết được hàm `swap(a, b)` hoán đổi hai biến của caller trong Java. Với C++ pass-by-reference (`int&`), method nhận chính biến của caller nên gán lại sẽ thấy ở ngoài; Java không có cơ chế đó.

Cũng phân biệt hai thuật ngữ: parameter là biến khai báo trong chữ ký method (`int n`), argument là giá trị thực truyền vào khi gọi (`inc(k)`).

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu trả lời ghi điểm: "pass-by-value, và với object thì value là reference", kèm ví dụ gán lại tham số.
- Hỏi tiếp: "Truyền `String` vào rồi sửa trong method?" → `String` bất biến, mọi "sửa" đều tạo object mới, caller không đổi.
- Ý Senior: method sửa ngầm object tham số (side effect) khó lần bug; ưu tiên trả về giá trị mới hoặc dùng object bất biến, copy phòng thủ khi nhận collection.
- **Hiểu lầm thường gặp:** "Object được truyền theo tham chiếu". Tham chiếu được truyền theo giá trị, hai điều này khác nhau.
