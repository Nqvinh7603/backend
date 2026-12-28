---
title: "Hard assert và soft assert khác nhau thế nào? Khi nào dùng soft assert?"
level: junior
access: pro
order: 410
subtopic: framework-basics
tags: [assertion, soft-assert, testng, assertj, junit5]
related: [testng-vs-junit5-automation, page-object-model-vs-page-factory]
quiz:
  question: "Test dùng TestNG SoftAssert kiểm 5 trường, 2 trường sai, nhưng test vẫn xanh. Lỗi ở đâu?"
  options:
    - "SoftAssert chỉ báo lỗi khi chạy song song"
    - "TestNG bỏ qua assert trong chế độ headless"
    - "Quên gọi softly.assertAll() ở cuối test"
    - "Phải bật cờ -ea của JVM thì SoftAssert mới chạy"
  answer: 2
  why: "SoftAssert chỉ gom lỗi lại. Phải gọi assertAll() ở cuối để ném lỗi tổng hợp; quên dòng đó thì test luôn xanh. AssertJ SoftAssertions.assertSoftly tự gọi giúp nên an toàn hơn."
  wrong:
    - "`SoftAssert` gom lỗi như nhau dù chạy tuần tự hay song song. Lỗi chỉ được ném khi gọi `assertAll()`."
    - "Headless là chế độ của trình duyệt, TestNG không biết tới nó và không bỏ qua assert nào."
    - "Cờ `-ea` chỉ bật từ khoá `assert` của Java. `SoftAssert` là class thường của TestNG, không phụ thuộc cờ này."
---

## Trả lời ngắn

Hard assert sai là dừng test ngay. Soft assert gom mọi chỗ sai, báo một lần ở cuối, hợp khi kiểm nhiều trường độc lập trên một màn.

| Loại | Sai một chỗ | Hợp khi |
|---|---|---|
| Hard | dừng ngay | bước sau phụ thuộc bước trước |
| Soft | chạy tiếp, báo cuối | kiểm nhiều trường của một trang |

**3 ý phải nói:**

1. Bước tiếp theo cần kết quả này: hard assert.
2. Kiểm nhiều ô trên một màn: soft assert.
3. Soft assert phải kết thúc bằng `assertAll()`.

## 1. Kiểm nhiều trường một lần bằng soft assert

Trang hồ sơ hiện sai tên, email và hạng thành viên. Với hard assert, test dừng ở tên. Sửa xong chạy lại mới lộ ra email, sửa tiếp mới tới hạng, mất ba lượt mở trình duyệt cho một màn hình. Soft assert cho thấy cả ba trong một lượt:

```java
SoftAssertions.assertSoftly(softly -> {
    softly.assertThat(page.name()).isEqualTo("Lan");
    softly.assertThat(page.email()).isEqualTo("lan@shop.local");
    softly.assertThat(page.tier()).isEqualTo("GOLD");
});   // tự gọi assertAll, báo cả 3 nếu sai cả 3
```

## 2. Quên `assertAll()` thì test luôn xanh

`SoftAssert` của TestNG chỉ gom lỗi vào một danh sách. Lỗi được ném ra khi bạn gọi `assertAll()` ở cuối test, nên thiếu dòng đó thì sai bao nhiêu trường test vẫn xanh.

`assertSoftly` của AssertJ ở trên tự gọi giúp, thông báo lỗi cũng dễ đọc, nên có AssertJ thì chọn nó. Dự án chỉ có JUnit thì dùng `assertAll(() -> ..., () -> ...)`, cũng chạy hết các phép kiểm rồi mới báo.

## 3. Đặt assert trong test, không trong Page Object

Viết assert trong test. `page.email()` chỉ đọc chữ trên màn hình rồi trả về. Nhét assert vào đó thì test khác, vốn mong một email khác, không dùng lại Page Object được nữa.

## Câu hỏi nối tiếp

- **Đăng nhập fail thì có kiểm tiếp không?** Không. Các bước sau đều cần đăng nhập, dùng hard assert để dừng luôn.
- **Trên UI nên assert cái gì?** Thứ người dùng thấy: chữ, số tiền, thông báo. Tên class CSS đổi lúc nào không biết.
- **Bẫy:** Dùng soft assert cho mọi bước thì đăng nhập hỏng kéo theo cả loạt lỗi giả, phải tự mò ra lỗi đầu tiên.
