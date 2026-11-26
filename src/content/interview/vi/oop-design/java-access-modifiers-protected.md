---
title: "Bốn access modifier trong Java là gì? protected thực sự cho truy cập từ đâu?"
level: junior
access: free
order: 20
tags: [oop, encapsulation, access-modifier]
posts: [lap-trinh-huong-doi-tuong]
related: [oop-four-pillars-java, java-class-object-constructor]
---

## Trả lời ngắn

Từ hẹp đến rộng: `private` (chỉ trong class), package-private/default (cùng package), `protected` (cùng package + lớp con ở package khác), `public` (mọi nơi). Điểm hay bị hỏi: lớp con ở package khác chỉ truy cập được member `protected` **qua tham chiếu kiểu của chính nó** (hoặc lớp con của nó), không qua một biến kiểu lớp cha.

## Giải thích sâu

| Modifier | Cùng class | Cùng package | Lớp con khác package | Nơi khác |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (có điều kiện) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

```java
package a;
public class Animal { protected int age; }

package b;
public class Dog extends a.Animal {
    void test(Dog other, a.Animal any) {
        age = 1;          // OK: của chính this
        other.age = 2;    // OK: tham chiếu kiểu Dog
        // any.age = 3;   // Lỗi compile: Animal có thể là Cat
    }
}
```

Lý do: `protected` cho phép lớp con truy cập phần "của mình" kế thừa, không cho nó đọc state của một lớp anh em (Cat) chỉ vì cùng cha.

Trong thực tế: field gần như luôn `private`; package-private rất hợp để giấu implementation trong package-by-feature (chỉ `public` API của module); `protected` nên dùng tiết kiệm vì nó là một phần API công khai với mọi lớp con.

## Mẹo trả lời / Câu hỏi nối tiếp

- Override không được thu hẹp quyền truy cập (`public` không thành `protected`).
- Top-level class chỉ có `public` hoặc package-private.
- Ý ghi điểm Senior: dùng package-private + Java module (`exports`) để thực thi ranh giới module, thay vì mọi thứ `public`.
- **Hiểu lầm thường gặp:** "`protected` chỉ cho lớp con". Thực ra cùng package cũng truy cập được, rộng hơn default.
