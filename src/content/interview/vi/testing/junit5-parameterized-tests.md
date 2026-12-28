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

Parameterized test chạy một method test với nhiều bộ dữ liệu, mỗi bộ là một lần chạy riêng. Dùng `@ParameterizedTest` kèm một nguồn dữ liệu:

| Nguồn | Dùng khi |
| --- | --- |
| `@ValueSource` | một tham số kiểu đơn giản |
| `@CsvSource` | vài tham số, viết được thành dòng chữ |
| `@MethodSource` | object phức tạp, dữ liệu tính ra |
| `@EnumSource` | chạy qua mọi giá trị enum |

**3 ý phải nói:**

1. Mỗi bộ dữ liệu báo xanh hay đỏ riêng.
2. Đặt tên lần chạy bằng `name = "{0} kg -> {1}"`.
3. Hành vi khác nhau vẫn cần test riêng.

## 1. Test bảng phí ship với `@CsvSource`

Phí ship cho 0,5 kg là 15.000 đồng, 2 kg là 25.000, 10 kg là 60.000. Ba trường hợp chỉ khác số, nên viết một method và để số vào `@CsvSource`:

```java
@ParameterizedTest(name = "{0} kg -> {1}")
@CsvSource({ "0.5, 15000", "2, 25000", "10, 60000" })
void shippingFee(double kg, long expected) {
    assertEquals(expected, fees.of(kg));
}
```

JUnit tự đổi chữ `"0.5"` sang `double` và chạy method ba lần. Mức 2 kg tính sai thì chỉ lần đó đỏ, hai lần kia vẫn chạy. Thêm mức phí mới chỉ là thêm một dòng.

## 2. Đổi sang `@MethodSource` khi dữ liệu là object

Một giỏ hàng có ba món và một mã giảm giá thì khó viết thành dòng CSV. Lúc đó viết một method `static` trả `Stream<Arguments>` rồi trỏ `@MethodSource` tới nó. Dữ liệu còn viết được thành chữ thì `@CsvSource` dễ đọc hơn, vì nằm ngay trên test.

## 3. Tách test riêng khi setup hoặc assert khác nhau

Method test bắt đầu có `if` theo tham số là dấu hiệu nên tách. Bảng dài 50 dòng cũng khó đọc: giữ giá trị 0, tại mốc, ngay sau mốc và vài giá trị đại diện. Với test nhận một chuỗi, thêm `@NullAndEmptySource` để có luôn ca `null` và rỗng.

## Câu hỏi nối tiếp

- **Cần thư viện gì?** `junit-jupiter-params`, có sẵn trong `spring-boot-starter-test`.
- **JUnit 6 có khác không?** Các annotation trên vẫn dùng như ở JUnit 5.
- **Bẫy:** Vòng `for` trong một `@Test` dừng ngay ở bộ sai đầu tiên, các bộ sau không chạy, và báo cáo chỉ có một test đỏ.
