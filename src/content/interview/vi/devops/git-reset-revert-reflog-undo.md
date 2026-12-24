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

**`git revert`** tạo **commit mới đảo ngược**, an toàn cho nhánh chung. **`git reset`** dịch branch về commit cũ, **viết lại lịch sử**, chỉ cho commit **chưa push**. Mất commit thì **`git reflog`** thường cứu được.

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

## 1. Ba chế độ reset khác nhau thế nào?

Giống sửa nhật ký: revert là viết thêm dòng "hôm qua ghi sai, sửa lại thế này"; reset là xé trang, chỉ ổn khi chưa ai đọc.

| Lệnh | Branch | Vùng staging | File đang sửa |
|---|---|---|---|
| `--soft` | dịch | giữ | giữ |
| `--mixed` (mặc định) | dịch | xoá | giữ |
| `--hard` | dịch | xoá | **ghi đè, mất sửa đổi** |

`reset --soft HEAD~3` hay dùng để gộp 3 commit thành một.

## 2. Revert hay reset?

- Commit đã push lên `main`, đồng đội đã pull: luôn **revert**.
- `commit --amend` sửa commit cuối (message, file quên); tạo hash mới nên **không amend commit đã push**.

## 3. Cứu commit đã mất thế nào?

```bash
git reflog                 # HEAD@{2}: commit: add payment retry
git reset --hard HEAD@{2}  # quay về đó, hoặc
git branch rescue a1b2c3d  # dựng lại branch bị xoá nhầm
```

Reflog **chỉ có ở máy bạn**, giữ khoảng 30–90 ngày. Sửa đổi **chưa từng `add` hay commit** mà bị `reset --hard` thì không cứu được.

## Câu hỏi nối tiếp

- **Tìm commit gây lỗi trong 500 commit?** `git bisect`, khoảng 9 bước nhờ chia đôi.
- **Chép commit sang nhánh khác?** Dùng `cherry-pick`, xem câu [Git cherry-pick dùng thế nào](https://steelreed.com/interview/devops/git-cherry-pick-usage/).
- **Revert một merge commit?** `git revert -m 1 <merge>`. Sau này muốn merge lại nhánh đó thì phải revert chính commit revert trước, nếu không Git coi các commit ấy đã có rồi.
- **Bẫy:** "`reset --hard` xoá commit vĩnh viễn ngay." Commit vẫn nằm trong reflog một thời gian.
