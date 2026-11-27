---
title: "Hoàn tác thay đổi trong Git thế nào: reset, revert, amend, reflog khác nhau ra sao?"
level: mid
access: free
order: 30
tags: [git, reset, revert]
posts: [git-branching-merge-rebase, git]
related: [git-object-model-commit-branch, git-merge-vs-rebase]
---

## Trả lời ngắn

`git revert` tạo commit mới đảo ngược một commit, an toàn cho nhánh đã chia sẻ. `git reset` dịch con trỏ branch về commit cũ, tức viết lại lịch sử, chỉ dùng cho commit chưa push. `--amend` thay commit cuối bằng commit mới. Lỡ tay mất commit thì `git reflog` gần như luôn cứu được vì object chưa bị xoá ngay.

## Giải thích sâu

### Ba chế độ reset

| Lệnh | Branch | Index | Working tree |
|---|---|---|---|
| `--soft` | Dịch | Giữ | Giữ |
| `--mixed` (mặc định) | Dịch | Reset | Giữ |
| `--hard` | Dịch | Reset | Ghi đè (mất sửa đổi chưa commit) |

`reset --soft HEAD~3` hay dùng để gộp 3 commit thành một.

### Revert vs reset

Trên `main` đã push, luôn revert: lịch sử vẫn tiến về trước, người khác pull không bị xung đột. Revert một merge commit cần `-m 1` để chỉ ra parent chính.

### Amend và cherry-pick

- `commit --amend` sửa message hoặc thêm file quên vào commit cuối; nó tạo hash mới, nên không amend commit đã push lên nhánh chung.
- `cherry-pick` chép một commit sang nhánh khác (ví dụ hotfix về nhánh release). Rủi ro: tạo bản sao với hash khác, sau này merge có thể conflict hoặc trùng thay đổi; nên cherry-pick từ `main` xuống release, không ngược lại.

### Cứu commit đã mất

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # hoặc
git branch rescue a1b2c3d  # cho branch bị xoá nhầm
```

Reflog chỉ có ở local và mặc định giữ 90 ngày (mục không còn truy cập được từ nhánh hiện tại: 30 ngày); sửa đổi chưa từng commit mà bị `reset --hard` thì không cứu được.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Tìm commit gây bug hồi quy trong 500 commit?" — `git bisect start`, đánh dấu good/bad, khoảng 9 bước (log2 500); `git bisect run ./test.sh` tự động hoá.
- Ý ghi điểm: phân biệt rõ thao tác "an toàn với lịch sử chung" (revert) và "viết lại lịch sử" (reset, amend, rebase).
- `git restore` và `git switch` (Git 2.23+) tách bớt việc của `checkout`, ít nhầm hơn.
- **Hiểu lầm thường gặp:** `reset --hard` xoá commit vĩnh viễn ngay lập tức; commit vẫn còn trong reflog tới khi hết hạn và gc.
