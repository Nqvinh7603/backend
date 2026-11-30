---
title: "Hoàn tác thay đổi trong Git thế nào: reset, revert, amend, reflog khác nhau ra sao?"
level: junior
access: free
order: 140
subtopic: git
tags: [git, reset, revert]
posts: [git-branching-merge-rebase, git]
related: [git-object-model-commit-branch, git-merge-vs-rebase]
---

## Trả lời ngắn

**`git revert`** tạo **commit mới đảo ngược** một commit, an toàn cho nhánh đã chia sẻ. **`git reset`** dịch con trỏ branch về commit cũ, tức **viết lại lịch sử**, chỉ dùng cho commit **chưa push**. `--amend` thay commit cuối bằng commit mới. Lỡ tay mất commit thì **`git reflog`** gần như luôn cứu được.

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

## 3. Amend và cherry-pick dùng khi nào?

- **`commit --amend`**: sửa message hoặc thêm file quên vào commit cuối; tạo hash mới, nên **không amend commit đã push** lên nhánh chung.
- **`cherry-pick`**: chép một commit sang nhánh khác (hotfix về nhánh release). Tạo bản sao **hash khác**, sau này merge có thể conflict hoặc trùng; nên cherry-pick **từ `main` xuống release**, không ngược lại.

## 4. Cứu commit đã mất thế nào?

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # quay về đó, hoặc
git branch rescue a1b2c3d  # dựng lại branch bị xoá nhầm
```

- Reflog **chỉ có ở local**, mặc định giữ **90 ngày** (mục không còn truy cập từ nhánh hiện tại: **30 ngày**).
- Sửa đổi **chưa từng commit** mà bị `reset --hard` thì **không cứu được**.

## Tóm tắt

- Revert cho lịch sử chung; reset, amend cho commit chưa push.
- soft giữ hết, mixed reset index, hard ghi đè working tree.
- Cherry-pick từ main xuống release.
- Reflog cứu commit, không cứu thay đổi chưa commit.

## Câu hỏi nối tiếp

- **Tìm commit gây bug trong 500 commit?** `git bisect start`, đánh dấu good/bad, ~9 bước (log₂ 500); `git bisect run ./test.sh` tự động hoá.
- **Có lệnh nào ít nhầm hơn `checkout`?** `git restore` và `git switch` (Git 2.23+) tách bớt việc của `checkout`.
- **Bẫy:** "`reset --hard` xoá commit vĩnh viễn ngay." Commit vẫn còn trong reflog tới khi hết hạn và gc.

::::deep[Phân loại thao tác theo mức an toàn với lịch sử chung]
- **An toàn với lịch sử chung**: `revert`, `merge`, commit mới. Chỉ thêm, không xoá.
- **Viết lại lịch sử**: `reset`, `commit --amend`, `rebase`, `filter-repo`. Tạo hash mới; chỉ dùng trên commit chưa ai khác dựa vào, hoặc khi cả team đã thống nhất (ví dụ xoá secret lỡ commit, kèm xoay secret ngay).
::::
