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

Tách một nhánh ngắn từ `main` mới nhất, commit từng phần nhỏ, đẩy lên rồi mở Pull Request. CI xanh, có người duyệt thì merge và xoá nhánh. Message viết dạng `type(scope): mô tả`.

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

## 1. Tạo nhánh, commit từng phần, mở PR

Kéo `main` về trước, để nhánh không bắt đầu từ code cũ. Làm xong một phần chạy được thì commit phần đó, đừng dồn tới cuối ngày.

```bash
git switch main && git pull
git switch -c feat/cancel-order
git add -p && git commit -m "feat(order): allow cancel before shipping"
git push -u origin feat/cancel-order    # rồi mở PR
```

`git add -p` hỏi từng đoạn có đưa vào commit không, nhờ vậy dòng log dò lỗi không lọt theo.

Trong PR, ghi ngắn gọn đổi gì, vì sao và đã thử thế nào. Người review đỡ phải đoán.

## 2. Viết commit message theo Conventional Commits

Sáu tháng sau có người tìm commit làm sai phí ship, và `update code` không giúp được gì. `fix(shipping): return zero fee for empty cart` thì đọc một dòng là biết. Đó là dạng Conventional Commits, phần đầu là loại thay đổi:

- `feat` cho tính năng mới, `fix` cho sửa lỗi.
- `refactor`, `test`, `docs`, `chore` khi người dùng không thấy gì khác.
- Thêm `!` như `feat(api)!: ...`, hoặc dòng `BREAKING CHANGE:`, khi phá tương thích.

Viết đều theo dạng này thì công cụ tự sinh được changelog và tự tăng version.

## Câu hỏi nối tiếp

- **`main` đi trước nhánh của bạn?** Kéo `main` vào nhánh (merge hoặc rebase), giải conflict, chạy test lại.
- **Squash khi merge?** Hợp khi commit trong nhánh lặt vặt; PR thành đúng một commit trên `main`. Đổi lại mất các bước lẻ, `git bisect` chỉ ra tới mức PR.
- **PR 2.000 dòng, hai ngày chưa ai review xong?** Tách thành các PR nhỏ nối tiếp nhau, mỗi PR một ý; PR to hay được duyệt qua loa và lọt lỗi.
- **Bẫy:** Gộp sửa lỗi, refactor và format vào một commit thì lúc bản sửa gây sự cố, muốn revert nó phải bỏ luôn cả hai thứ kia.
