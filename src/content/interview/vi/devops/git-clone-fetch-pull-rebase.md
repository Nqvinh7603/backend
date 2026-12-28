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

`clone` tạo repo local, làm một lần. `fetch` tải commit mới về `origin/main`, không đụng nhánh hay file đang sửa. `pull` là fetch rồi merge, `pull --rebase` là fetch rồi rebase.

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

## 1. Xem commit mới trên remote bằng `git fetch`

Bạn đã `clone` repo từ tuần trước và đang có vài file chưa commit. `git fetch` chỉ cập nhật `origin/main`, tức bản ghi của máy bạn về nhánh trên remote. Nhánh và file của bạn y nguyên, nên cứ fetch rồi đọc log, thấy ổn hãy commit phần của mình và tích hợp:

```bash
git fetch origin
git log --oneline HEAD..origin/main   # remote có gì mình chưa có
git rebase origin/main                # hoặc git merge origin/main
```

## 2. `git pull` khác `git pull --rebase` thế nào

Giả sử remote có thêm C, còn bạn đã commit D, cả hai cùng mọc từ B:

```text
Remote: A ─ B ─ C        Local: A ─ B ─ D
pull:           A ─ B ─ C ─ M     (M: merge commit)
pull --rebase:  A ─ B ─ C ─ D'    (D phát lại trên C, hash mới)
```

`git pull` nối hai bên bằng merge commit M. `git pull --rebase` đặt D lên trên C, lịch sử thẳng nhưng D thành commit khác với hash khác. Trên nhánh cá nhân nên chọn rebase, đặt sẵn bằng `git config --global pull.rebase true`, để log khỏi đầy merge commit chẳng nói lên điều gì.

Chưa cấu hình mà hai bên đã rẽ nhánh như trên thì Git từ khoảng 2.33 dừng lại, bắt bạn chọn `--rebase`, `--no-rebase` hoặc `--ff-only`.

## Câu hỏi nối tiếp

- **`origin/main` khác `main`?** `origin/main` là nhánh remote ở lần fetch cuối; `main` là nhánh của bạn.
- **Clone repo lớn trong CI cho nhanh?** `--depth 1` chỉ lấy commit mới nhất. Cần tag hay diff với `main` thì thiếu lịch sử, khi đó dùng `--filter=blob:none`.
- **`pull` báo sẽ ghi đè file đang sửa?** Git dừng trước khi đụng file. Commit hoặc `git stash` trước, hay chạy `git pull --rebase --autostash`.
- **Bẫy:** Rebase cả những commit người khác đã dựa vào thì hash đổi, lần pull sau của họ dễ thấy cùng một thay đổi hai lần.
