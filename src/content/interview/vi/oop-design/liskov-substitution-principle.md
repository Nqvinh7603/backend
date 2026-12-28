---
title: "Liskov Substitution là gì? Vì sao Square extends Rectangle sai, và còn ví dụ vi phạm nào khác?"
level: mid
access: pro
order: 240
subtopic: solid
tags: [solid, lsp, inheritance]
posts: [solid-voi-vi-du-java, ke-thua-dong-goi-va-da-hinh]
related: [composition-over-inheritance, overloading-vs-overriding-dispatch, srp-and-interface-segregation]
quiz:
  question: "`Square extends Rectangle`, `setWidth` cũng đổi height. Với `r` là `Square`: `r.setWidth(5); r.setHeight(4);` rồi kỳ vọng `r.area() == 20`. Kết luận?"
  options:
    - "Không sao, vì về toán học hình vuông là hình chữ nhật"
    - "Vi phạm LSP: `Square` phá điều mà code dùng `Rectangle` dựa vào"
    - "Vi phạm OCP, vì phải sửa `Rectangle` để thêm `Square`"
    - "Chỉ test sai; sửa kỳ vọng thành 16 là xong"
  answer: 1
  why: "LSP đòi kiểu con thay được kiểu cha mà chương trình vẫn đúng; `Square` có setter phá hậu điều kiện width, height độc lập của `Rectangle`. \"Là\" trong toán học không bằng thay thế được về hành vi."
  wrong:
    - "Quan hệ trong toán không bảo đảm thay thế được về hành vi: code dùng `Rectangle` tin width và height độc lập."
    - "Không ai phải sửa `Rectangle` để thêm `Square`. Cái hỏng là lớp con không thay được lớp cha."
    - "Kỳ vọng 20 đúng với mọi `Rectangle`. Sửa thành 16 là bắt code gọi phải biết nó đang cầm `Square`."
---

## Trả lời ngắn

Chỗ nào nhận kiểu cha thì đưa kiểu con vào vẫn phải chạy đúng. Hình vuông là hình chữ nhật trong toán, nhưng `Square` có setter thì không thay được `Rectangle`.

```mermaid
flowchart TD
  C["Code dùng Rectangle"] --> W["setWidth 5, setHeight 4"]
  W -->|"Rectangle thật"| E["Diện tích 20: đúng"]
  W -->|"thực ra là Square"| S["Diện tích 16: vỡ"]
```

**3 ý phải nói:**

1. Kiểu con thay được kiểu cha.
2. Không đòi nhiều hơn, không hứa ít hơn cha.
3. Sửa bằng tách interface hoặc composition.

## 1. Vì sao `Square extends Rectangle` vi phạm LSP

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16, vỡ
}
```

Đưa `Rectangle` vào thì ra 20. Đưa `Square` vào thì `setHeight(4)` đổi luôn chiều rộng thành 4 để giữ bốn cạnh bằng nhau. Người viết `resize` không sai, vì `Rectangle` cho họ tin rằng rộng và cao độc lập.

Bỏ setter ở cả hai lớp thì `new Square(4)` dùng ở đâu cũng đúng.

## 2. Lớp con phải giữ những điều lớp cha hứa

Lớp con không được đòi thêm. `withdraw()` của cha chỉ cần số tiền, lớp con đòi cả OTP thì code gọi cũ hỏng. Kết quả cũng không được kém lời hứa: cha hứa giá hiện tại mà `getPrice()` của lớp con trả giá cũ 10 phút là vi phạm.

Còn điều gì cha luôn giữ, như `balance >= 0`, lớp con phải giữ theo. Ném thêm loại exception mà code gọi cha không biết để bắt cũng tính là phá lời hứa.

## 3. Repository chỉ đọc vi phạm LSP vì `save()`

`ReadOnlyRepository implements Repository`, nên nó buộc phải có `save()` và ném `UnsupportedOperationException`.

Tách thành `Readable` và `Writable`, class chỉ đọc thì chỉ implement `Readable`. Nếu chỉ muốn dùng lại code của lớp cha thì chọn composition. Khi một interface có nhiều implementation, cho tất cả chạy chung một bộ contract test.

## Câu hỏi nối tiếp

- **Dấu hiệu nhanh của vi phạm?** Có `instanceof` để xử lý riêng một lớp con.
- **Khi nào mới nên kế thừa?** Khi lớp con cư xử đúng như lớp cha hứa, giống nhau về cách phân loại thì chưa đủ.
- **Bẫy:** Override đúng signature thì compiler im lặng, nhưng LSP nói về hành vi. Phần đó chỉ test mới bắt được.
