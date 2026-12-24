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

**LSP**: chỗ nào dùng kiểu cha thì **dùng kiểu con vẫn phải đúng**. Hình vuông "là" hình chữ nhật trong toán học **chưa chắc thay thế được về hành vi**.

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

## 1. Square/Rectangle vỡ thế nào?

Giống thuê tài xế: hợp đồng ghi "lái được xe số sàn", người thay ca chỉ lái xe số tự động thì không thay được dù cũng là tài xế.

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16, vỡ
}
```

Nếu cả hai **immutable** (không setter) thì `new Square(4)` vẫn đúng mọi nơi. Lỗi nằm ở hành vi thay đổi.

## 2. Ba điều kiện của LSP là gì?

| Điều kiện | Lớp con phải | Ví dụ vi phạm |
|---|---|---|
| Đầu vào | không đòi nhiều hơn | `withdraw()` của lớp con đòi thêm OTP |
| Kết quả | không hứa ít hơn | `getPrice()` trả giá cũ 10 phút, cha hứa giá hiện tại |
| Bất biến của cha | giữ nguyên | cha bảo đảm `balance >= 0`, lớp con cho âm |

## 3. Backend còn vi phạm ở đâu?

- `ReadOnlyRepository implements Repository` nhưng `save()` ném `UnsupportedOperationException`.
- Lớp con ném exception mới mà code gọi cha không xử lý.
- Sửa: tách interface theo năng lực (`Readable`, `Writable`), chạy cùng một bộ contract test cho mọi implementation.

## Câu hỏi nối tiếp

- **Dấu hiệu nhanh của vi phạm?** Có `instanceof` để xử lý riêng một lớp con.
- **Vì sao quan trọng với kế thừa?** Chỉ kế thừa khi "là" đúng về hành vi, không phải về cách phân loại.
- **Bẫy:** "Override đúng signature là thoả LSP." LSP là về hành vi; compiler không kiểm tra được.
