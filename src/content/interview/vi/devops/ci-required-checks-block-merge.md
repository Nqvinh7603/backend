---
status: hidden
title: "Làm sao để một PR làm hỏng build không thể merge vào main?"
level: junior
access: pro
order: 920
subtopic: delivery
tier: extended
tags: [ci, github-actions, branch-protection, pull-request]
posts: [ci-cd-pipeline-cho-backend]
related: [ci-cd-pipeline-stages-spring-boot, feature-branch-flow-commit-messages, slow-spring-boot-test-suite]
quiz:
  question: "Workflow CI đã chạy `./mvnw verify` trên mọi PR, nhưng vẫn có PR đỏ được merge. Còn thiếu gì?"
  options:
    - "Đánh dấu job CI là required check trong luật bảo vệ nhánh `main`"
    - "Chạy CI thêm một lần sau khi merge"
    - "Nhắc team trong group chat đừng merge khi đỏ"
    - "Thêm `continue-on-error: true` để job luôn chạy hết"
  answer: 0
  why: "CI chỉ báo kết quả; nút merge bị khoá khi job đó là required status check trong branch protection hoặc ruleset. `continue-on-error` trên một bước còn để bước lỗi mà job vẫn xanh."
  wrong:
    - "Lúc đó code hỏng đã nằm trong `main`. CI sau merge chỉ báo muộn, không chặn được gì."
    - "Lời nhắc không khoá được nút merge. Ai vội hoặc quên vẫn bấm được."
    - "`continue-on-error` cho job xanh dù bước bên trong lỗi, nên PR hỏng càng dễ lọt."
---

## Trả lời ngắn

CI chạy build và test **trên mọi PR**; còn **chặn merge** là việc của **luật bảo vệ nhánh**: bắt buộc qua PR, bắt buộc job CI xanh, cấm đẩy thẳng vào `main`.

```mermaid
flowchart TD
  P["Mở PR"] --> C["CI: ./mvnw verify"]
  C -->|"đỏ"| X["Nút merge bị khoá"]
  C -->|"xanh"| R["Review duyệt"]
  R --> M["Merge vào main"]
```

**3 ý phải nói:**

1. CI chạy trên PR, không chỉ trên `main`.
2. Job CI là required check.
3. Cấm push thẳng, kể cả admin.

## 1. Cấu hình thế nào?

Giống cửa soát vé: có máy quét (CI) chưa đủ, cửa phải không mở khi vé lỗi.

```yaml
# .github/workflows/ci.yml
on: pull_request
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: 25, cache: maven }
      - run: ./mvnw -B verify
```

Rồi vào **Settings → Branches/Rules** của `main`: require pull request, require status check `build`, tuỳ chọn require branch up to date.

## 2. Giữ cổng này đáng tin

- **Test flaky** thì sửa hoặc cách ly, đừng để cả team quen bấm chạy lại.
- **Chạy được ở máy**: dùng cùng lệnh `./mvnw verify` và cùng JDK với CI.
- **Nhanh**: dưới 10 phút, cache Maven, test chậm chạy riêng.

## Câu hỏi nối tiếp

- **Hai PR cùng xanh nhưng merge xong `main` đỏ?** Bật require up to date hoặc merge queue để test bản đã gộp.
- **Admin có được bỏ qua?** Nên không; ngoại lệ phải có lý do và ghi lại.
- **Workflow có lọc `paths:` bị bỏ qua thì sao?** Required check treo `Pending`, PR không merge được; còn job bị skip thì tính là đạt. Dùng một job tổng `if: always()` tự kiểm kết quả các job nó `needs` làm required check.
- **Bẫy:** "Có pre-commit hook là đủ." Hook chạy ở máy, bỏ qua được bằng `--no-verify`; cổng thật là CI.
