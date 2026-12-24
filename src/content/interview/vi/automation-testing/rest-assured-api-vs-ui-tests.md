---
title: "Test API bằng REST Assured thế nào? Khi nào nên test qua API thay vì qua UI?"
level: mid
access: pro
order: 610
subtopic: strategy
tags: [rest-assured, api-testing, test-pyramid, automation-test]
posts: [lo-trinh-automation-test-java]
related: [automation-test-data-environment-config, when-to-automate-vs-manual-testing, maintainable-automation-framework-design]
quiz:
  question: "Cần kiểm 30 tổ hợp quy tắc giảm giá của giỏ hàng. Cách nào hợp lý nhất?"
  options:
    - "30 test UI, mỗi test bấm qua cả luồng mua hàng"
    - "Kiểm tay trước mỗi lần release"
    - "Test qua API cho 30 tổ hợp, giữ 1–2 test UI cho luồng chính"
    - "Một test UI dài kiểm cả 30 tổ hợp liên tiếp"
  answer: 2
  why: "Quy tắc nghiệp vụ kiểm qua API nhanh và ít vỡ hơn nhiều so với UI. UI chỉ cần chứng minh luồng chính nối đúng. Đó là tinh thần test pyramid."
  wrong:
    - "30 lần bấm qua cả luồng thì chậm và dễ vỡ vì giao diện, trong khi thứ cần kiểm là quy tắc tính giá."
    - "30 tổ hợp kiểm tay mỗi lần release vừa tốn công vừa dễ sót, đúng loại việc lặp lại nên tự động hoá."
    - "Tổ hợp đầu fail là các tổ hợp sau không được chạy, và test dài rất khó biết hỏng ở đâu."
---

## Trả lời ngắn

**REST Assured** gọi HTTP và kiểm phản hồi kiểu `given / when / then`. Quy tắc nghiệp vụ kiểm **qua API**; **UI** chỉ giữ vài **luồng chính**.

| Tầng | Số lượng | Một test mất |
|---|---|---|
| Unit | nhiều nhất | mili giây |
| API, integration | nhiều | dưới 1 giây |
| UI end-to-end | ít | 10–60 giây |

**3 ý phải nói:**

1. Logic và dữ liệu: test qua API.
2. UI: luồng chính và hiển thị.
3. Dùng API để chuẩn bị dữ liệu cho test UI.

## 1. Một test REST Assured

Như gọi điện hỏi kho thay vì lái xe tới tận nơi xem.

```java
given().baseUri(baseUrl).auth().oauth2(token)
    .contentType(JSON).body(Map.of("sku", "TSHIRT-M", "qty", 2))
.when().post("/api/orders")
.then().statusCode(201).body("status", equalTo("NEW")).body("total", equalTo(398000));
```

## 2. API giúp test UI

- Tạo user, đơn hàng qua API, rồi mới mở trình duyệt ở đúng màn cần test.
- Đăng nhập qua API, gắn cookie vào trình duyệt: bỏ màn đăng nhập ở 200 test.

## 3. Kiểm gì ở API?

Status code, body, lỗi validate (400), quyền (401, 403), và hợp đồng JSON (schema) để biết khi backend đổi field.

## Câu hỏi nối tiếp

- **Kiểm schema thế nào?** `matchesJsonSchemaInClasspath("order.json")`.
- **Có cần kiểm DB sau khi gọi API?** Khi cần chắc dữ liệu lưu đúng; ưu tiên đọc lại qua API GET.
- **Bẫy:** "UI test kiểm được mọi thứ." Kiểm được, nhưng chậm, vỡ nhiều và khó chỉ ra lỗi nằm ở đâu.
