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
  why: "Quy tắc nghiệp vụ kiểm qua API nhanh và ổn định hơn nhiều so với UI. UI chỉ cần chứng minh luồng chính nối đúng. Đó là tinh thần test pyramid."
  wrong:
    - "30 lần bấm qua cả luồng thì chậm và dễ hỏng khi giao diện đổi, trong khi thứ cần kiểm là quy tắc tính giá."
    - "30 tổ hợp kiểm tay mỗi lần release vừa tốn công vừa dễ sót, đúng loại việc lặp lại nên tự động hoá."
    - "Tổ hợp đầu fail là các tổ hợp sau không được chạy, và test dài rất khó biết hỏng ở đâu."
---

## Trả lời ngắn

REST Assured gọi HTTP rồi kiểm phản hồi theo kiểu `given / when / then`. Quy tắc nghiệp vụ nên kiểm qua API, UI chỉ giữ vài luồng chính.

| Tầng | Số lượng | Một test mất |
|---|---|---|
| Unit | nhiều nhất | mili giây |
| API, integration | nhiều | dưới 1 giây |
| UI end-to-end | ít | 10–60 giây |

**3 ý phải nói:**

1. Logic và dữ liệu: test qua API.
2. UI: luồng chính và hiển thị.
3. Dùng API để chuẩn bị dữ liệu cho test UI.

## 1. Test API đặt hàng bằng REST Assured

Áo `TSHIRT-M` giá 199.000 đồng. Đặt hai cái thì server phải trả 201, đơn ở trạng thái `NEW`, tổng tiền 398.000:

```java
given().baseUri(baseUrl).auth().oauth2(token)
    .contentType(JSON).body(Map.of("sku", "TSHIRT-M", "qty", 2))
.when().post("/api/orders")
.then().statusCode(201).body("status", equalTo("NEW")).body("total", equalTo(398000));
```

Test này không mở trình duyệt nên chạy rất nhanh, và khi đỏ thì báo luôn field nào sai. Viết thêm các ca lỗi: body thiếu field ra 400, không có token ra 401, sai quyền ra 403.

## 2. Kiểm 30 tổ hợp giảm giá qua API

Đi qua UI, mỗi test mất 10–60 giây, nên 30 test chạy lần lượt tốn từ 5 tới 30 phút. Gọi API thì mỗi test dưới 1 giây, cả 30 test chưa tới nửa phút. Giữ một hai test UI để chắc nút Đặt hàng gọi đúng API và giá hiện đúng.

## 3. Chuẩn bị dữ liệu và đăng nhập qua API

Test UI cho trang chi tiết đơn không cần bấm lại từ bước chọn hàng. Tạo user và đơn qua API rồi mở thẳng trang đó. Đăng nhập cũng lấy cookie qua API được: mở một trang cùng domain, gọi `addCookie`, rồi tải lại. 200 test khỏi phải đi qua màn đăng nhập.

## Câu hỏi nối tiếp

- **Biết backend đổi field bằng cách nào?** Kiểm schema: `matchesJsonSchemaInClasspath("order.json")`, cần thêm module `json-schema-validator`.
- **Có cần kiểm DB sau khi gọi API?** Khi cần chắc dữ liệu lưu đúng; ưu tiên đọc lại qua API GET.
- **Bẫy:** Dồn hết vào test UI thì vẫn kiểm được, nhưng suite chậm, hay vỡ, và mỗi lần đỏ phải dò từ trình duyệt xuống tận DB.
