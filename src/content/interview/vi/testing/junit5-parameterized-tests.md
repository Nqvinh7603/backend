---
title: "Parameterized test trong JUnit 5 là gì, và khi nào dùng @CsvSource hay @MethodSource?"
level: junior
access: pro
order: 150
subtopic: unit-tests
tier: extended
tags: [junit5, parameterized-test, unit-test]
posts: [unit-test-junit-5-va-mockito]
related: [unit-test-aaa-junit5, mock-stub-spy-mockito, test-coverage-vs-test-quality]
quiz:
  question: "Cần test hàm tính phí ship với 6 cặp (cân nặng, phí) ghi được thành chữ. Cách gọn nhất?"
  options:
    - "Một `@ParameterizedTest` với `@CsvSource`, mỗi dòng một cặp"
    - "Sáu method `@Test` chép nhau, mỗi method một cặp"
    - "Một `@Test` có vòng `for` qua mảng 6 cặp"
    - "Một `@RepeatedTest(6)` đọc cặp theo số lần lặp"
  answer: 0
  why: "`@CsvSource` cho mỗi dòng thành một lần chạy riêng, báo lỗi đúng dòng sai. Vòng `for` dừng ở cặp sai đầu tiên và không nói rõ cặp nào; `@RepeatedTest` chỉ lặp cùng một đầu vào."
  wrong:
    - "Chạy được, nhưng là sáu bản chép cùng một đoạn code: đổi cách gọi hàm là phải sửa sáu chỗ."
    - "Vòng `for` dừng ở cặp sai đầu tiên, các cặp sau không chạy và báo cáo chỉ có một test."
    - "`@RepeatedTest` sinh ra để lặp cùng một test; lấy dữ liệu theo số lần lặp thì báo cáo không cho biết cặp nào sai."
---

## Trả lời ngắn

**Parameterized test** chạy **một method test với nhiều bộ dữ liệu**, mỗi bộ là **một lần chạy riêng**. Dùng `@ParameterizedTest` cùng một nguồn dữ liệu.

| Nguồn | Dùng khi |
| --- | --- |
| `@ValueSource` | một tham số kiểu đơn giản |
| `@CsvSource` | vài tham số, viết được thành dòng chữ |
| `@MethodSource` | object phức tạp, dữ liệu tính ra |
| `@EnumSource` | chạy qua mọi giá trị enum |

**3 ý phải nói:**

1. Mỗi bộ dữ liệu báo đỏ hay xanh riêng.
2. Đặt tên lần chạy bằng `name = "{0} kg -> {1}"`.
3. Không thay được test cho từng hành vi khác nhau.

## 1. Viết thế nào?

Giống chấm bài theo đáp án: cùng một cách chấm, nhiều bài.

```java
@ParameterizedTest(name = "{0} kg -> {1}")
@CsvSource({ "0.5, 15000", "2, 25000", "10, 60000" })
void shippingFee(double kg, long expected) {
    assertEquals(expected, fees.of(kg));
}
```

## 2. Khi nào không dùng?

- Các trường hợp cần setup và assert khác nhau: tách thành test riêng.
- Bảng 50 dòng không ai đọc nổi: giữ ranh giới (0, biên, quá biên) và vài giá trị đại diện.
- Ca `null` và chuỗi rỗng: thêm `@NullAndEmptySource` thay vì viết tay.

## Câu hỏi nối tiếp

- **Cần thư viện gì?** `junit-jupiter-params`, có sẵn trong `spring-boot-starter-test`.
- **`@MethodSource` trả về gì?** Method `static` trả `Stream<Arguments>`, mỗi phần tử một bộ tham số.
- **Bẫy:** "Vòng `for` trong một `@Test` cũng vậy." Nó dừng ở lỗi đầu tiên và không nói bộ nào sai.
