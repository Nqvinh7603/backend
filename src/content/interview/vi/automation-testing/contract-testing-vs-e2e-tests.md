---
title: "Bộ E2E chạy 2 giờ và hay đỏ vì service khác đổi API. Contract test thay được phần nào của E2E, phần nào vẫn phải giữ?"
level: mid
access: pro
order: 620
subtopic: strategy
tags: [contract-testing, pact, e2e, test-strategy, api-testing]
posts: [lo-trinh-automation-test-java, test-flaky-selenium-7-nguyen-nhan]
related: [rest-assured-api-vs-ui-tests, when-to-automate-vs-manual-testing, smoke-sanity-regression-testing, maintainable-automation-framework-design]
quiz:
  question: "Team Order đổi tên field `totalPrice` thành `total` trong response. Test nào báo lỗi sớm nhất và chỉ đúng chỗ nhất?"
  options:
    - "Bộ E2E chạy đêm, khi màn hình giỏ hàng hiện giá trống"
    - "Contract test chạy trong PR của team Order, vì contract của Checkout vẫn đòi `totalPrice`"
    - "Unit test của Checkout với response giả do chính Checkout viết"
    - "Smoke test sau khi deploy lên production"
  answer: 1
  why: "Contract ghi lại field mà consumer dùng; provider chạy contract ngay trong PR của mình nên lỗi hiện trước khi merge, và chỉ rõ field nào. E2E bắt được muộn và chỉ thấy triệu chứng; mock tự viết của Checkout vẫn xanh."
  wrong:
    - "E2E đêm chạy sau khi đã merge, và chỉ thấy triệu chứng là giá trống chứ không chỉ ra field bị đổi tên."
    - "Response giả do Checkout viết vẫn có `totalPrice`, nên test này vẫn xanh dù Order đã đổi."
    - "Lúc đó thay đổi đã lên production và người dùng có thể đã gặp lỗi. Đây là lúc phát hiện muộn nhất."
---

## Trả lời ngắn

Contract test thay phần E2E **chỉ kiểm hai service còn hiểu nhau** (field, kiểu, status code). E2E giữ **vài luồng chính** để kiểm cả hệ thống ghép lại.

```mermaid
flowchart LR
  C["Checkout test<br/>với mock Pact"] --> F["Contract<br/>các field cần"]
  F --> B["Pact Broker"]
  B --> V["Order chạy contract<br/>trong PR của mình"]
  V --> D["can-i-deploy"]
```

**3 ý phải nói:**

1. Contract bắt đổi API ngay trong PR của provider.
2. Contract không kiểm nghiệp vụ hay giao diện.
3. E2E chỉ giữ vài luồng quan trọng nhất.

## 1. Mỗi loại bắt được lỗi gì?

Giống lắp ổ cắm: contract kiểm phích và ổ còn khớp chân; E2E là cắm thử cả căn nhà xem đèn có sáng.

| Lỗi | Contract | E2E |
|---|---|---|
| Đổi tên, xoá field, đổi kiểu | bắt sớm, chỉ đúng field | bắt muộn, chỉ thấy triệu chứng |
| Đổi status code, URL | có | có |
| Tính sai tiền, sai nghiệp vụ | không | có |
| Sai cấu hình môi trường, sai dữ liệu | không | có |
| Lỗi giao diện | không | có |

## 2. Contract test chạy thế nào?

1. Consumer (Checkout) viết test gọi **mock của Pact**, khai báo các field mình cần.
2. Pact sinh **file contract**, đẩy lên **Pact Broker**.
3. Provider (Order) chạy contract với **code thật** trong CI; dữ liệu cần thì dựng bằng **provider state**.
4. Trước deploy, `can-i-deploy` hỏi broker: còn khớp mọi consumer không.

## 3. Đề xuất cho bộ E2E 2 giờ

- Test nào chỉ kiểm **hình dạng API** thì chuyển sang contract, chạy vài giây trong PR.
- Giữ 5–10 luồng E2E: đăng nhập, đặt hàng, thanh toán.

## Câu hỏi nối tiếp

- **Tester làm gì?** Soát contract có đủ ca lỗi (404, 422), viết provider state, gắn `can-i-deploy` vào pipeline.
- **Khác [REST Assured](https://steelreed.com/interview/automation-testing/rest-assured-api-vs-ui-tests/)?** REST Assured gọi một service đang chạy; contract kiểm hai bên khớp mà không dựng cả hệ.
- **Bẫy:** "Có contract test thì bỏ hết E2E." Contract không biết tiền tính đúng hay nút bấm được.
