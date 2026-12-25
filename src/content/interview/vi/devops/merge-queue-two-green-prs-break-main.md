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

CI của mỗi PR chỉ test PR đó **trên `main` cũ**. Git không báo conflict, nhưng **bản gộp chưa ai build**. **Merge queue** build bản gộp trước khi merge.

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

## 1. Bật merge queue trên GitHub Actions

Giống hai người cùng sửa một công thức nấu ăn, mỗi người nếm bản của mình thấy ngon, gộp lại thì mặn.

Ruleset của `main`: bật **Require merge queue**, required check là `build`. Workflow phải chạy cả sự kiện `merge_group`:

```yaml
on:
  pull_request:
  merge_group:        # CI chạy trên bản gộp do queue tạo ra
```

Thiếu `merge_group` thì check không bao giờ báo về, queue đứng mãi.

## 2. Chọn cách nào?

- **Require branch up to date**: đơn giản, nhưng mỗi lần `main` đổi thì mọi PR phải rebase và chạy lại; team đông thì nghẽn.
- **Merge queue**: tự xếp hàng, gộp và test theo lượt; hợp với repo nhiều PR mỗi ngày, nhất là khi agent mở PR liên tục.

## Câu hỏi nối tiếp

- **Queue chậm vì CI 20 phút?** Cho queue gộp nhiều PR một lượt, và làm CI nhanh hơn.
- **Chặn PR đỏ ngay từ đầu?** Xem [Làm sao để PR hỏng build không merge được?](https://steelreed.com/interview/devops/ci-required-checks-block-merge/).
- **Bẫy:** "Không conflict là merge an toàn." Git chỉ so dòng chữ, không biết code còn compile hay không.
