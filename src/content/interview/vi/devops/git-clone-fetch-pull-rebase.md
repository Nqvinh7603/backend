---
title: "git clone, fetch, pull và pull --rebase khác nhau thế nào?"
level: junior
access: pro
order: 120
subtopic: git
tags: [git, fetch, pull, rebase]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-object-model-commit-branch, git-reset-revert-reflog-undo]
quiz:
  question: "Bạn đang sửa dở vài file và muốn xem đồng nghiệp đã push gì lên `main` mà không đụng tới nhánh của mình. Dùng gì?"
  options:
    - "`git fetch`, rồi xem `git log HEAD..origin/main`"
    - "`git pull`, vì nó chỉ tải về chứ không tích hợp"
    - "`git clone` lại repo vào thư mục hiện tại"
    - "`git pull --rebase`, vì rebase không đổi nhánh local"
  answer: 0
  why: "`fetch` chỉ cập nhật `origin/main`, không đụng nhánh hay file đang sửa. `pull` là fetch + merge (hoặc rebase với `--rebase`), nên nó tích hợp vào nhánh hiện tại."
  wrong:
    - "`git pull` là fetch rồi merge vào nhánh hiện tại, nên nó có tích hợp."
    - "`git clone` không chạy vào thư mục đang có file. Nó dùng để tạo repo local lần đầu."
    - "Rebase viết lại commit local lên trên `origin/main`, tức là có đổi nhánh của bạn."
---

## Trả lời ngắn

**`clone`** tạo repo local từ remote, **một lần**. **`fetch`** chỉ tải về và cập nhật **`origin/main`**, **không đụng** nhánh hay file đang sửa. **`pull`** = fetch + merge; **`pull --rebase`** = fetch + rebase.

```mermaid
flowchart TD
  R["Remote"] -->|"git clone, lần đầu"| L["Repo local"]
  R -->|"git fetch"| O["origin/main cập nhật<br/>nhánh của bạn y nguyên"]
  O -->|"merge: pull"| M["main có merge commit"]
  O -->|"rebase: pull --rebase"| B["Commit local phát lại<br/>lên trên, lịch sử thẳng"]
```



**3 ý phải nói:**

1. `fetch` luôn an toàn.
2. `pull` là fetch rồi tích hợp.
3. Rebase chỉ commit chưa push.

## 1. Bốn lệnh làm gì?

Giống đọc báo: `clone` là đặt mua lần đầu; `fetch` là nhận báo mới để trên bàn, chưa đọc; `pull` là nhận rồi đọc ngay, gộp vào hiểu biết của mình.

| Lệnh | Cập nhật `origin/*` | Đổi nhánh đang làm |
|---|---|---|
| `git fetch` | có | không |
| `git pull` | có | merge vào |
| `git pull --rebase` | có | đặt commit của mình lên trên |

## 2. Xem trước rồi mới tích hợp?

```bash
git fetch origin
git log --oneline HEAD..origin/main   # remote có gì mình chưa có
git rebase origin/main                # hoặc git merge origin/main
```

## 3. Lịch sử khác nhau ra sao?

```text
Remote: A ─ B ─ C        Local: A ─ B ─ D
pull:           A ─ B ─ C ─ M     (M: merge commit)
pull --rebase:  A ─ B ─ C ─ D'    (D phát lại trên C, hash mới)
```

Nên đặt `git config --global pull.rebase true` cho nhánh cá nhân. Chưa cấu hình mà hai bên đã rẽ nhánh thì Git mới (từ khoảng 2.33) không tự merge nữa: `git pull` dừng và bắt chọn `--rebase`, `--no-rebase` hoặc `--ff-only`.

## Câu hỏi nối tiếp

- **`origin/main` khác `main`?** `origin/main` là ảnh chụp nhánh remote lần fetch cuối; `main` là nhánh của bạn.
- **Clone repo lớn trong CI cho nhanh?** `--depth 1` chỉ lấy commit mới nhất. Đổi lại `git describe`, version theo tag hay diff với `main` sẽ thiếu lịch sử; khi đó dùng `--filter=blob:none`.
- **`pull` báo sẽ ghi đè file đang sửa?** Git dừng trước khi đụng vào file; commit hoặc `git stash` trước, hay chạy `git pull --rebase --autostash`.
- **Bẫy:** "`pull --rebase` an toàn trên mọi nhánh." Nó viết lại commit chưa push; đừng rebase commit người khác đã dựa vào.
