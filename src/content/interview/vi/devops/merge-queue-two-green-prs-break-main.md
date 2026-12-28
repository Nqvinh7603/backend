---
title: "Hai PR đều xanh CI, merge xong thì `main` đỏ. Chuyện gì xảy ra và chặn thế nào?"
level: mid
access: pro
order: 960
subtopic: delivery
tier: extended
tags: [ci, github-actions, merge-queue, branch-protection, pull-request]
posts: [ci-cd-pipeline-cho-backend]
related: [ci-required-checks-block-merge, github-actions-pin-commit-sha, git-merge-vs-rebase]
quiz:
  question: "PR A đổi tên `findActive()` thành `findEnabled()`. PR B, mở từ trước, thêm một chỗ gọi `findActive()`. Cả hai xanh. Merge cả hai thì sao?"
  options:
    - "Git báo conflict nên không merge được PR thứ hai"
    - "CI chạy lại trên PR thứ hai nên tự chặn"
    - "Vẫn chạy được vì Java tự tìm method gần đúng"
    - "`main` không compile: mỗi PR chỉ được test trên `main` cũ, không ai test bản đã gộp"
  answer: 3
  why: "Hai PR sửa hai file khác nhau nên Git không thấy conflict. CI của mỗi PR chạy trên `main` tại lần chạy cuối của PR và không chạy lại khi `main` đổi; bản gộp A + B chưa từng được build. Merge queue hoặc require up to date mới test đúng bản sẽ vào `main`."
  wrong:
    - "Hai PR sửa những dòng khác nhau nên Git gộp êm. Git so text, không biết method đã bị đổi tên."
    - "CI của PR không tự chạy lại khi `main` đổi. Kết quả xanh cũ vẫn được dùng để merge."
    - "Java không đoán tên method: gọi `findActive()` khi nó không còn tồn tại là lỗi compile."
---

## Trả lời ngắn

CI của mỗi PR chỉ test PR đó với `main` cũ, chưa ai build bản gộp cả hai. Merge queue build bản gộp trước, xanh mới cho vào `main`.

```mermaid
flowchart TD
  A["PR A xanh trên main cũ"] --> M["main"]
  B["PR B xanh trên main cũ"] --> M
  M --> R["main = A + B: chưa ai build, đỏ"]
  Q["Merge queue: build main + A + B trước"] --> G["Xanh mới merge"]
```

**3 ý phải nói:**

1. Xanh trên `main` cũ chưa chắc xanh khi gộp.
2. Không conflict vẫn có thể hỏng.
3. Bật merge queue hoặc require up to date.

## 1. PR A đổi tên method, PR B gọi tên cũ

PR A đổi `findActive()` thành `findEnabled()`. PR B mở từ trước, thêm một chỗ gọi `findActive()` ở file khác. Trên nhánh của B method cũ vẫn còn, nên CI của B xanh.

A được merge trước. CI của B không chạy lại khi `main` đổi, nên B vẫn xanh và cũng được merge. Git không báo conflict vì hai PR sửa những dòng khác nhau. Khi `main` build, trình biên dịch báo không tìm thấy `findActive()`.

## 2. Merge queue cần workflow chạy sự kiện `merge_group`

Trong ruleset của `main`, bật Require merge queue và chọn check `build` là bắt buộc. GitHub tạo một nhánh tạm gồm `main`, các PR đứng trước và PR này, rồi chạy CI trên nhánh đó.

```yaml
on:
  pull_request:
  merge_group:        # CI chạy trên bản gộp do queue tạo ra
```

Thiếu dòng `merge_group` thì `build` không chạy cho nhánh tạm và PR không merge được.

## 3. Require up to date đủ dùng cho team ít PR

Tuỳ chọn Require branches to be up to date bắt PR phải cập nhật theo `main` mới nhất và chạy lại CI trước khi merge. Nhưng cứ một PR vào `main` là các PR còn lại phải làm lại. Vài PR mỗi ngày thì nên chọn cách này, còn PR mở liên tục thì dùng merge queue.

## Câu hỏi nối tiếp

- **Queue chậm vì CI mất 20 phút?** Cho queue gộp nhiều PR vào một lượt, và rút ngắn CI.
- **Chặn PR đỏ ngay từ đầu?** Xem [Làm sao để PR hỏng build không merge được?](https://steelreed.com/interview/devops/ci-required-checks-block-merge/).
- **Bẫy:** Git không báo conflict chưa có nghĩa là merge an toàn. Git chỉ so dòng chữ, code gộp xong có thể không compile.
