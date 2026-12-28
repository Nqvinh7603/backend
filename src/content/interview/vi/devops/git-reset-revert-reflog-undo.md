---
status: hidden
title: "Hoàn tác thay đổi trong Git thế nào: reset, revert, amend, reflog khác nhau ra sao?"
level: junior
access: pro
order: 160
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
  wrong:
    - "Cách này viết lại lịch sử `main` mà đồng đội đã pull: máy họ lệch với remote, lần push sau dễ đưa commit lỗi trở lại."
    - "`--amend` thay commit cũ bằng commit mới, tức cũng viết lại lịch sử; push thường sẽ bị từ chối."
    - "`reflog` chỉ là nhật ký HEAD trên máy bạn, không sửa hay xoá được gì trên remote."
---

## Trả lời ngắn

Commit đã lên nhánh chung thì `git revert`, tạo commit mới đảo ngược nó. Chưa push thì `--amend` hoặc `git reset`, hai lệnh này viết lại lịch sử. Lỡ mất commit thì tìm trong `git reflog`.

```mermaid
flowchart TD
  Q["Muốn hoàn tác commit"] --> P{"Đã push lên nhánh chung?"}
  P -->|"rồi"| V["git revert: commit đảo ngược"]
  P -->|"chưa, chỉ commit cuối"| A["git commit --amend"]
  P -->|"chưa, nhiều commit"| R["git reset --soft/--mixed/--hard"]
  R -->|"lỡ tay"| L["git reflog rồi reset về"]
```

**3 ý phải nói:**

1. Revert cho nhánh chung.
2. Reset chỉ cho commit chưa push.
3. Reflog không cứu file chưa commit.

## 1. Revert commit đã push

Đồng đội đã pull commit lỗi trên `main`. Chạy `git revert <commit>`, Git tạo một commit làm ngược lại, mọi người pull như thường là xong.

Nếu bạn reset `main` rồi force push, máy họ vẫn giữ commit lỗi. Ai đó pull rồi push là nó quay lại.

## 2. Amend và reset commit chưa push

Quên một file hay gõ sai message thì `git commit --amend`. Lệnh này tạo commit có hash mới, nên push rồi thì đừng dùng. Muốn lùi nhiều commit thì dùng `git reset`, khác nhau ở chỗ giữ lại những gì:

| Lệnh | Branch | Vùng staging | File đang sửa |
|---|---|---|---|
| `--soft` | dịch | giữ | giữ |
| `--mixed` (mặc định) | dịch | xoá | giữ |
| `--hard` | dịch | xoá | ghi đè, mất sửa đổi |

Gộp 3 commit thành một: `git reset --soft HEAD~3` rồi commit lại.

## 3. Khôi phục commit bằng `git reflog`

Sau `reset --hard`, commit chưa mất ngay. Git ghi lại mỗi lần HEAD di chuyển, tìm dòng trước lúc reset rồi quay về:

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # quay về đó, hoặc
git branch rescue a1b2c3d  # dựng lại branch bị xoá nhầm
```

Nhật ký này chỉ có trên máy bạn và giữ khoảng 30–90 ngày. Sửa đổi chưa từng `add` hay commit không có trong đó, `reset --hard` là mất hẳn.

## Câu hỏi nối tiếp

- **Tìm commit gây lỗi trong 500 commit?** `git bisect`, khoảng 9 bước nhờ chia đôi.
- **Chép commit sang nhánh khác?** Dùng `cherry-pick`, xem câu [Git cherry-pick dùng thế nào](https://steelreed.com/interview/devops/git-cherry-pick-usage/).
- **Revert một merge commit?** `git revert -m 1 <merge>`. Sau này muốn merge lại nhánh đó thì phải revert chính commit revert trước.
- **Bẫy:** Tin rằng reflog cứu được mọi thứ rồi `reset --hard` khi còn file sửa dở. Commit thì tìm lại được, phần đang sửa thì không.
