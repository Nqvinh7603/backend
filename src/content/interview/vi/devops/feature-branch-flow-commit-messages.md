---
status: hidden
title: "Kể quy trình làm một tính năng với Git: tạo nhánh, commit, mở PR; commit message nên viết thế nào?"
level: junior
access: pro
order: 130
subtopic: git
tags: [git, feature-branch, conventional-commits, pull-request]
posts: [git, git-branching-merge-rebase]
related: [git-clone-fetch-pull-rebase, merge-conflict-resolution, code-review-purpose-pr-preparation]
quiz:
  question: "Bạn vừa sửa lỗi tính sai phí ship khi giỏ hàng rỗng. Commit message nào theo Conventional Commits?"
  options:
    - "`update code`"
    - "`fix(shipping): return zero fee for empty cart`"
    - "`Fixed bug #2 + refactor + format lại file`"
    - "`feat: sửa lỗi`"
  answer: 1
  why: "Dạng `type(scope): mô tả` với `fix` cho sửa lỗi, mô tả nói rõ thay đổi gì. `feat` dành cho tính năng mới; gộp sửa lỗi, refactor và format vào một commit làm khó review và khó revert."
  wrong:
    - "Không có `type` và không nói thay đổi gì, nên không theo dạng `type(scope): mô tả`."
    - "Không có `type:` ở đầu, lại gộp ba việc vào một commit nên khó review và khó revert."
    - "Đúng dạng nhưng sai `type`: sửa lỗi dùng `fix`, `feat` dành cho tính năng mới. Mô tả cũng không nói sửa gì."
---

## Trả lời ngắn

Mỗi tính năng một **nhánh ngắn** tách từ `main` mới nhất, **commit nhỏ** có message rõ, đẩy lên và mở **Pull Request**. CI xanh, có người duyệt thì mới merge, rồi xoá nhánh.

```mermaid
flowchart TD
  A["pull main mới nhất"] --> B["switch -c feat/cancel-order"]
  B --> C["commit nhỏ, message rõ"]
  C --> D["push, mở PR"]
  D --> E["CI xanh + review"]
  E --> F["merge, xoá nhánh"]
```

**3 ý phải nói:**

1. Nhánh sống ngắn, ít conflict.
2. Một commit một ý.
3. Merge qua PR, không đẩy thẳng `main`.

## 1. Các lệnh chính

Giống viết nháp ở trang riêng rồi mới chép vào sổ chung.

```bash
git switch main && git pull
git switch -c feat/cancel-order
git add -p && git commit -m "feat(order): allow cancel before shipping"
git push -u origin feat/cancel-order    # rồi mở PR
```

## 2. Conventional Commits là gì?

Quy ước `type(scope): mô tả ngắn`:

- `feat`: tính năng mới; `fix`: sửa lỗi.
- `refactor`, `test`, `docs`, `chore`: không đổi hành vi với người dùng.
- Thay đổi phá tương thích: thêm `!` (`feat(api)!: ...`) hoặc dòng `BREAKING CHANGE:`.

Lợi ích: đọc `git log` hiểu ngay, công cụ tự sinh changelog và tăng version.

## Câu hỏi nối tiếp

- **`main` đi trước nhánh của bạn?** Kéo `main` vào nhánh (merge hoặc rebase), giải conflict, chạy test lại.
- **Squash khi merge?** Hợp khi commit trong nhánh lặt vặt; PR thành đúng một commit trên `main`. Đổi lại mất các bước lẻ, `git bisect` chỉ ra tới mức PR.
- **PR 2.000 dòng, hai ngày chưa ai review xong?** Tách thành các PR nhỏ nối tiếp nhau, mỗi PR một ý; PR to hay được duyệt qua loa và lọt lỗi.
- **Bẫy:** "Một commit cuối ngày 'update code' cho mọi thay đổi." Không review và không revert riêng từng phần được.
