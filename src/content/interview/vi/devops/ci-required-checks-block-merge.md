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

CI chạy build và test trên mọi PR. Muốn khoá nút merge thì luật bảo vệ nhánh `main` phải yêu cầu job CI xanh và cấm đẩy thẳng.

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

## 1. Job đỏ chưa đủ để GitHub khoá nút merge

Mặc định GitHub hiện dấu đỏ cạnh commit nhưng vẫn cho bấm merge. Việc đầu tiên là có một job chạy trên mọi PR:

```yaml
# .github/workflows/ci.yml
on: pull_request
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-java@v6
        with: { distribution: temurin, java-version: 25, cache: maven }
      - run: ./mvnw -B verify
```

Sau đó mở **Settings → Branches** hoặc **Rules**, thêm luật cho `main`:

- Bắt buộc đi qua pull request.
- Bắt buộc status check `build` đạt. Tên này là tên job trong file YAML.
- Không cho ai bỏ qua luật, kể cả admin.

Từ lúc này, `./mvnw verify` lỗi là nút merge bị khoá.

## 2. Test flaky làm mất tác dụng của required check

Một test lúc xanh lúc đỏ khiến cả team quen tay bấm chạy lại, tới khi test đỏ vì lỗi thật cũng không ai đọc log. Hãy sửa nó hoặc tách khỏi job bắt buộc cho tới khi sửa xong.

Job cũng nên xong trong khoảng 10 phút: cache Maven, đưa test chậm sang job khác. Dùng cùng lệnh và cùng JDK trên máy dev để tái hiện lỗi trước khi push.

## Câu hỏi nối tiếp

- **Hai PR cùng xanh nhưng merge xong `main` đỏ?** Bắt nhánh phải cập nhật theo `main`, hoặc dùng merge queue để test bản đã gộp.
- **Workflow bị bỏ qua vì lọc `paths:` thì sao?** Required check treo `Pending`, PR không merge được; còn job bị skip thì tính là đạt. Lấy một job tổng `if: always()`, tự kiểm kết quả các job trong `needs`, làm required check.
- **Bẫy:** Dựa vào pre-commit hook để chặn code hỏng. Hook chạy ở máy dev, thêm `--no-verify` là bỏ qua được.
