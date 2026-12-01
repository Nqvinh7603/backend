---
title: "Hoàn tác thay đổi trong Git thế nào: reset, revert, amend, reflog khác nhau ra sao?"
level: junior
access: free
order: 140
subtopic: git
tags: [git, reset, revert]
posts: [git-branching-merge-rebase, git]
related: [git-object-model-commit-branch, git-merge-vs-rebase, git-cherry-pick-usage]
quiz:
  question: "Một commit lỗi đã push lên `main` và đồng đội đã pull về. Hoàn tác thế nào?"
  options:
    - "`git revert <commit>` để tạo commit mới đảo ngược thay đổi"
    - "`git reset --hard HEAD~1` rồi `push --force` lên `main`"
    - "`git commit --amend` để sửa lại commit đó rồi push"
    - "`git reflog` để xoá commit đó khỏi lịch sử trên remote"
  answer: 0
  why: "Revert thêm một commit đảo ngược, không viết lại lịch sử nên an toàn cho nhánh chung. Reset và amend viết lại lịch sử, chỉ dùng cho commit chưa push; reflog chỉ là nhật ký ở local."
---

## Trả lời ngắn

**`git revert`** tạo **commit mới đảo ngược**, an toàn cho nhánh đã chia sẻ. **`git reset`** dịch con trỏ branch về commit cũ, tức **viết lại lịch sử**, chỉ dùng cho commit **chưa push**. Lỡ mất commit thì **`git reflog`** gần như luôn cứu được.

```mermaid
flowchart TD
  Q["Muốn hoàn tác commit"] --> P{"Đã push lên nhánh chung?"}
  P -->|"rồi"| V["git revert: commit đảo ngược"]
  P -->|"chưa, chỉ commit cuối"| A["git commit --amend"]
  P -->|"chưa, nhiều commit"| R["git reset --soft/--mixed/--hard"]
  R -->|"lỡ tay"| L["git reflog rồi reset về"]
```

**3 ý phải nói:**

1. **Revert** cho lịch sử chung; **reset, amend** chỉ cho commit chưa push.
2. **`--soft`** giữ cả index và file, **`--mixed`** (mặc định) reset index, **`--hard`** ghi đè working tree.
3. **Reflog** cứu được commit tới khi hết hạn và gc, nhưng **không cứu thay đổi chưa commit**.

## 1. Ba chế độ reset khác nhau thế nào?

| Lệnh | Branch | Index | Working tree |
|---|---|---|---|
| `--soft` | Dịch | Giữ | Giữ |
| `--mixed` (mặc định) | Dịch | Reset | Giữ |
| `--hard` | Dịch | Reset | Ghi đè (mất sửa đổi chưa commit) |

`reset --soft HEAD~3` hay dùng để **gộp 3 commit** thành một.

## 2. Revert hay reset?

- Trên `main` **đã push**: luôn **revert**; lịch sử vẫn tiến về trước, người khác pull không xung đột.
- Revert **một merge commit** cần `-m 1` để chỉ parent chính.

## 3. Amend dùng khi nào?

- **`commit --amend`**: sửa message hoặc thêm file quên vào commit cuối; tạo hash mới, nên **không amend commit đã push** lên nhánh chung.
- Muốn chép một commit sang nhánh khác thì dùng `cherry-pick`, xem câu [Git cherry-pick dùng thế nào](/interview/devops/git-cherry-pick-usage/).

## 4. Cứu commit đã mất thế nào?

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # quay về đó, hoặc
git branch rescue a1b2c3d  # dựng lại branch bị xoá nhầm
```

- Reflog **chỉ có ở local**, mặc định giữ **90 ngày** (mục không còn truy cập từ nhánh hiện tại: **30 ngày**).
- Sửa đổi **chưa từng commit** mà bị `reset --hard` thì **không cứu được**.

## Câu hỏi nối tiếp

- **Tìm commit gây bug trong 500 commit?** `git bisect start`, đánh dấu good/bad, ~9 bước (log₂ 500); `git bisect run ./test.sh` tự động hoá.
- **Có lệnh nào ít nhầm hơn `checkout`?** `git restore` và `git switch` (Git 2.23+) tách bớt việc của `checkout`.
- **Bẫy:** "`reset --hard` xoá commit vĩnh viễn ngay." Commit vẫn còn trong reflog tới khi hết hạn và gc.

::::deep[Phân loại thao tác theo mức an toàn với lịch sử chung]
- **An toàn với lịch sử chung**: `revert`, `merge`, commit mới. Chỉ thêm, không xoá.
- **Viết lại lịch sử**: `reset`, `commit --amend`, `rebase`, `filter-repo`. Tạo hash mới; chỉ dùng trên commit chưa ai khác dựa vào, hoặc khi cả team đã thống nhất (ví dụ xoá secret lỡ commit, kèm xoay secret ngay).
::::
