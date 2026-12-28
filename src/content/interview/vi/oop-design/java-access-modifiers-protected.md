---
title: "Bốn access modifier trong Java là gì? protected thực sự cho truy cập từ đâu?"
level: junior
access: free
order: 130
subtopic: oop-basics
tags: [oop, encapsulation, access-modifier]
posts: [lap-trinh-huong-doi-tuong]
related: [oop-four-pillars-java, java-class-object-constructor]
quiz:
  question: "`package a; public class Base { protected int x; }` và `package b; class Sub extends Base`. Trong một method của `Sub`, dòng nào lỗi compile?"
  options:
    - "`this.x = 1;`"
    - "`Sub s = new Sub(); s.x = 1;`"
    - "`super.x = 1;`"
    - "`Base b = new Base(); b.x = 1;`"
  answer: 3
  why: "Lớp con ở package khác chỉ truy cập member `protected` qua tham chiếu kiểu của chính nó (hoặc lớp con của nó). Qua biến kiểu `Base` thì không được."
  wrong:
    - "`x` được kế thừa nên `Sub` dùng được trên chính object của nó, dù `Base` ở package khác."
    - "Biến `s` có kiểu `Sub`, đúng kiểu của lớp đang truy cập, nên `protected` cho phép."
    - "`super.x` vẫn là field của chính object hiện tại, phần kế thừa từ `Base`, nên hợp lệ."
---

## Trả lời ngắn

Từ hẹp tới rộng: `private`, default (cùng package), `protected` (thêm lớp con ở package khác), `public`. Lớp con khác package chỉ dùng được `protected` qua tham chiếu kiểu của chính nó.

```mermaid
flowchart TD
  B["Lớp con khác package<br/>dùng member protected"] --> Q["Qua tham chiếu kiểu gì?"]
  Q -->|"kiểu chính nó, this"| OK["Được"]
  Q -->|"kiểu lớp cha"| NO["Lỗi compile"]
```

**3 ý phải nói:**

1. `private` < default < `protected` < `public`.
2. `protected` cũng mở cho cùng package.
3. Field gần như luôn `private`.

## 1. Phạm vi truy cập của bốn access modifier

Khai báo `private int age` trong class `Animal` thì chỉ code trong `Animal` đọc được. Bỏ chữ `private`, không ghi gì cả, thì mọi class cùng package đọc được. `protected` mở thêm cho lớp con ở package khác, còn `public` thì ai cũng vào.

| Modifier | Cùng class | Cùng package | Lớp con khác package | Nơi khác |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (có điều kiện) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

## 2. Truy cập `protected` từ lớp con khác package

Ví dụ này giải thích chữ "có điều kiện" trong bảng. `age` là `protected`, còn `Dog` ở khác package với `Animal`:

```java
public class Dog extends a.Animal {          // khác package với Animal
    void test(Dog other, a.Animal any) {
        age = 1;        // OK: của chính this
        other.age = 2;  // OK: tham chiếu kiểu Dog
        any.age = 3;    // lỗi compile: Animal có thể là Cat
    }
}
```

Hai dòng đầu chạm vào `age` của một `Dog` nên được phép. Tới dòng cuối, compiler chỉ biết `any` là một `Animal`, và `Dog` không có quyền sửa dữ liệu của `Cat` chỉ vì hai lớp chung cha.

## 3. Nên chọn access modifier nào

Field cứ để `private`. Class và method chỉ dùng trong nội bộ package thì không ghi modifier, dành `public` cho phần nơi khác được gọi. `protected` nên dùng ít, vì lớp con ở đâu cũng có thể đang dựa vào member đó và bạn khó đổi nó về sau.

## Câu hỏi nối tiếp

- **Override có được thu hẹp quyền không?** Không, `public` không thể thành `protected`.
- **Constructor `private` dùng khi nào?** Singleton, class tiện ích, hoặc buộc tạo qua static factory.
- **Bẫy:** Nhiều người nhớ `protected` là "chỉ lớp con" rồi tưởng nó kín hơn default. Thật ra class cùng package cũng vào được, nên nó rộng hơn.
