---
title: "Wrapper class và autoboxing là gì? Vì sao Integer a = 128, b = 128 thì a == b lại false?"
level: junior
access: free
order: 260
subtopic: types-operators
tags: [wrapper, autoboxing]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-double-equals-vs-equals, bigdecimal-money-floating-point]
quiz:
  question: "`Integer a = 127, b = 127; Integer c = 128, d = 128;` Hai biểu thức `a == b` và `c == d` ra gì (cấu hình mặc định)?"
  options:
    - "`true` và `true`"
    - "`false` và `false`"
    - "`true` và `false`"
    - "`false` và `true`"
  answer: 2
  why: "Autoboxing gọi `Integer.valueOf`, vốn cache -128..127, nên `a` và `b` là cùng object. 128 nằm ngoài cache nên ra hai object khác nhau; so giá trị wrapper phải dùng `equals`."
  wrong:
    - "128 nằm ngoài cache -128..127, nên `c` và `d` là hai object khác nhau và `c == d` là `false`."
    - "127 nằm trong cache của `Integer.valueOf`, nên `a` và `b` là cùng một object và `a == b` là `true`."
    - "Ngược lại: 127 nằm trong cache nên ra `true`, còn 128 ngoài cache nên ra `false`."
---

## Trả lời ngắn

Autoboxing là Java tự đổi `int` thành object `Integer`. Số từ -128 đến 127 lấy từ cache nên cùng object, còn mỗi lần đổi 128 ra một object mới.

```mermaid
flowchart TD
  A["Integer c = 128"] -->|"autoboxing"| V["Integer.valueOf(128)"]
  V -->|"trong -128..127"| K["object trong cache"]
  V -->|"ngoài khoảng"| N["object mới mỗi lần"]
  N -->|"c == d"| F["false: so identity"]
  N -->|"c.equals(d)"| T["true: so giá trị"]
```

**3 ý phải nói:**

1. So giá trị `Integer` phải dùng `equals`.
2. Đổi `null` về `int` ném `NullPointerException`.
3. Dữ liệu số lớn dùng `int`, tránh `Integer`.

## 1. `Integer` cache từ -128 đến 127 và `==`

Đoạn so hai số lượng bằng `==` qua hết test vì dữ liệu test toàn số nhỏ. Tới lúc có đơn 128 món, hai bên bằng nhau mà code bảo khác.

Khi gán `int` cho `Integer`, compiler chèn lời gọi `Integer.valueOf`. Method này giữ sẵn object cho -128 đến 127, ngoài khoảng đó thì tạo mới. `==` chỉ xem có cùng object hay không.

```java
Integer a = 127, b = 127;  a == b;  // true (cùng object trong cache)
Integer c = 128, d = 128;  c == d;  // false (hai object)
c.equals(d);                         // true
```

## 2. Unboxing `null` ném `NullPointerException`

`m.get` không tìm thấy key nên trả `null`. Java phải đổi `null` đó về `int`, và lỗi xảy ra ngay tại phép gán.

```java
Map<String, Integer> m = new HashMap<>();
int x = m.get("missing");  // NullPointerException (null không đổi được về int)
```

Có giá trị mặc định thì viết `m.getOrDefault("missing", 0)`.

## 3. Khi nào dùng `Integer`, khi nào dùng `int`

Generics bắt buộc dùng `Integer`: có `List<Integer>`, không có `List<int>`. Cột database cho phép trống cũng cần, vì `null` nói được là chưa có giá trị.

Còn lại cứ dùng `int`. Mỗi `Integer` tốn khoảng 16 byte so với 4 byte, và biến cộng dồn khai là `Long sum` thì `sum += i` tạo object mới gần như mỗi lượt.

## Câu hỏi nối tiếp

- **`new Integer(5)` thì sao?** Luôn tạo object mới và đã bị đánh dấu sắp xoá; dùng `Integer.valueOf`.
- **Field entity nên dùng `Integer` hay `int`?** Cột cho phép trống dùng `Integer`, luôn có giá trị dùng `int`.
- **Bẫy:** Thấy `==` đúng với vài số nhỏ rồi để luôn trong code. Id vượt 127 là phép so bắt đầu sai mà không báo lỗi gì.
