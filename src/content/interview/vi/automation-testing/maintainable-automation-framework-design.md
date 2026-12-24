---
title: "Thiết kế một automation framework Java dễ bảo trì cho đội 5–10 tester thế nào?"
level: senior
access: pro_only
order: 660
subtopic: strategy
tags: [framework-design, page-object-model, automation-test, maintainability]
posts: [lo-trinh-automation-test-java]
related: [page-object-model-vs-page-factory, rest-assured-api-vs-ui-tests, selenium-vs-playwright-vs-cypress]
quiz:
  question: "Sau một năm, suite 1.200 test UI chạy 3 giờ và đỏ 5% mỗi đêm, không ai tin kết quả. Việc nào nên làm trước?"
  options:
    - "Thêm 3 lần retry cho mọi test"
    - "Mua thêm máy để chạy song song nhiều hơn"
    - "Viết thêm test để tăng độ phủ"
    - "Đo test flaky và chậm nhất, cách ly, chuyển phần kiểm logic xuống API"
  answer: 3
  why: "Suite không được tin thì vô giá trị. Đo để biết test nào gây nhiễu, cách ly và sửa, đẩy kiểm logic xuống API cho nhanh và ổn định. Retry và thêm máy chỉ giấu vấn đề và tốn tiền hơn."
  wrong:
    - "Retry làm test flaky thành xanh và suite còn chạy lâu hơn. Lỗi thật lúc có lúc không cũng bị che luôn."
    - "Thêm máy thì chạy nhanh hơn nhưng vẫn đỏ 5%, nên kết quả vẫn không ai tin."
    - "Thêm test vào suite đang nhiễu chỉ làm nó chậm và đỏ nhiều hơn. Phải lấy lại niềm tin trước."
---

## Trả lời ngắn

Chia **lớp rõ ràng**: kịch bản → page object → lõi (driver, wait, cấu hình), cạnh đó là API client. Luật: **test độc lập, không sleep, dữ liệu tự tạo**.

```mermaid
flowchart TD
  T["Test: kịch bản nghiệp vụ"] --> P["Page / component object"]
  T --> A["API client, data builder"]
  P --> C["Lõi: DriverFactory, Wait, Config"]
  A --> C
  C --> R["Allure, screenshot, log"]
```

**3 ý phải nói:**

1. Lớp tách bạch, test đọc như kịch bản.
2. Logic xuống API, UI giữ luồng chính.
3. Theo dõi tỉ lệ flaky và thời gian suite.

## 1. Cấu trúc thư mục

Như bếp nhà hàng: khu sơ chế, khu nấu, khu ra món; không ai cắt rau trên bàn ra món.

```text
src/test/java/
  tests/checkout/        kịch bản, chỉ gọi page và API
  pages/, components/    locator + hành động
  api/, data/            REST Assured client, builder
  core/                  DriverFactory, Waits, Config, listener
```

## 2. Quy ước giữ suite khoẻ

- Review code test như code sản phẩm; cấm `Thread.sleep` bằng lint hoặc ArchUnit.
- PR: smoke dưới 10 phút. Ban đêm: regression song song.
- Retry tối đa một lần, ghi nhận; test flaky vào danh sách cách ly, có người nhận.

## 3. Đo cái gì?

Thời gian suite, tỉ lệ fail không do lỗi sản phẩm, số bug test bắt được trước release. Tăng số test mà các số này xấu đi là đang nợ kỹ thuật.

## Câu hỏi nối tiếp

- **Framework tự viết hay dùng sẵn (Serenity, Selenide)?** Dùng sẵn nếu hợp; tự viết lớp mỏng quanh nó.
- **Ai viết test UI?** Tester và dev cùng viết; locator `data-testid` thành hợp đồng chung.
- **Bẫy:** đo thành công bằng số test. 1.200 test không ai tin kém hơn 200 test luôn đúng.
