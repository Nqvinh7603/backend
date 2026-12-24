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

**Hard assert** sai là dừng ngay. **Soft assert** gom mọi chỗ sai, báo một lần ở cuối. Soft hợp khi kiểm **nhiều trường độc lập** trên một màn.

| Loại | Sai một chỗ | Hợp khi |
|---|---|---|
| Hard | dừng ngay | bước sau phụ thuộc bước trước |
| Soft | chạy tiếp, báo cuối | kiểm nhiều trường của một trang |

**3 ý phải nói:**

1. Bước tiếp theo cần kết quả này: hard assert.
2. Kiểm nhiều ô trên một màn: soft assert.
3. Soft assert phải kết thúc bằng `assertAll()`.

## 1. Ví dụ

Như chấm bài kiểm tra: chấm hết các câu rồi mới trả điểm, không dừng ở câu sai đầu tiên.

```java
SoftAssertions.assertSoftly(softly -> {
    softly.assertThat(page.name()).isEqualTo("Lan");
    softly.assertThat(page.email()).isEqualTo("lan@shop.local");
    softly.assertThat(page.tier()).isEqualTo("GOLD");
});   // tự gọi assertAll, báo cả 3 nếu sai cả 3
```

## 2. Thư viện nào?

- TestNG: `SoftAssert` + `assertAll()`.
- JUnit 5: `assertAll(() -> ..., () -> ...)`.
- AssertJ: `assertSoftly`, thông báo lỗi dễ đọc nhất.

## 3. Đặt assert ở đâu?

Trong **test**, không trong Page Object. Page Object trả dữ liệu, test quyết định đúng sai.

## Câu hỏi nối tiếp

- **Đăng nhập fail thì có soft assert tiếp không?** Không; các bước sau vô nghĩa, dùng hard assert.
- **Assert cái gì trên UI?** Kết quả người dùng thấy, không phải chi tiết CSS.
- **Bẫy:** soft assert mọi thứ. Lỗi ở bước đầu kéo theo hàng chục lỗi giả phía sau.
