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

Contract test thay phần E2E chỉ kiểm hai service còn hiểu nhau: field, kiểu, status code. E2E giữ vài luồng chính để kiểm cả hệ thống ghép lại.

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

## 1. Chiều merge, đêm E2E mới đỏ

Team Order đổi `totalPrice` thành `total`, unit test của họ xanh nên merge. Đêm đó E2E báo giỏ hàng hiện giá trống, sáng hôm sau phải lần từ màn hình ngược về Order.

Nếu có contract, PR của Order đã đỏ từ chiều với đúng tên field bị thiếu. Unit test bên Checkout không giúp được, vì response giả do Checkout tự viết vẫn còn `totalPrice`.

## 2. Contract đi từ Checkout sang Order

1. Checkout viết test gọi mock của Pact, khai các field mình cần.
2. Pact sinh file contract, đẩy lên Pact Broker.
3. CI của Order chạy contract đó với code thật; ca nào cần dữ liệu thì dựng bằng provider state.
4. Trước khi deploy, `can-i-deploy` hỏi broker bản này còn khớp với các consumer không.

## 3. Lỗi mà contract không thấy

Order tính sai tổng tiền nhưng vẫn trả đúng field, đúng kiểu thì contract vẫn xanh. Nút bấm bị che, URL cấu hình sai ở staging cũng vậy. Mấy lỗi này cần E2E.

Với bộ 2 giờ, test nào chỉ kiểm hình dạng API thì chuyển sang contract, chạy vài giây ngay trong PR. Giữ lại 5–10 luồng như đăng nhập, đặt hàng, thanh toán.

## Câu hỏi nối tiếp

- **Tester làm gì ở đây?** Soát contract có đủ ca lỗi (404, 422), viết provider state, gắn `can-i-deploy` vào pipeline.
- **Khác [REST Assured](https://steelreed.com/interview/automation-testing/rest-assured-api-vs-ui-tests/) chỗ nào?** REST Assured gọi một service đang chạy. Contract kiểm hai bên khớp nhau mà không phải dựng cả hệ thống.
- **Bẫy:** Bỏ hết E2E sau khi có contract thì không còn test nào biết khách có thanh toán được không.
