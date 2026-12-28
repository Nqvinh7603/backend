---
status: hidden
title: "Merge và rebase khác nhau thế nào? Khi nào dùng squash, khi nào force push an toàn?"
level: mid
access: pro
order: 180
subtopic: git
tags: [git, merge, rebase]
posts: [git-branching-merge-rebase]
related: [git-object-model-commit-branch, git-branching-strategy-trunk-vs-gitflow]
quiz:
  question: "Bạn rebase nhánh feature của riêng mình (đã push trước đó) lên `main`. Push lại thì bị từ chối. Làm gì là an toàn?"
  options:
    - "`git push --force` để ghi đè remote cho nhanh"
    - "`git pull` để merge bản cũ vào rồi push lại"
    - "`git push --force-with-lease` lên nhánh riêng đó"
    - "`git push --force` lên `main` để đồng bộ hai nhánh"
  answer: 2
  why: "Rebase đổi hash nên phải force push; `--force-with-lease` từ chối nếu remote có commit bạn chưa thấy, tránh xoá việc của người khác. `--force` trơn ghi đè bất kể, còn `pull` merge lại kéo bản commit cũ về thành trùng lặp."
  wrong:
    - "Push lên được, nhưng `--force` ghi đè cả commit trên remote mà bạn chưa thấy, ví dụ của đồng đội vừa đẩy lên."
    - "`pull` merge các commit cũ trước rebase vào lại, nên mỗi thay đổi xuất hiện hai lần trong lịch sử."
    - "`main` là nhánh chung, force push lên đó xoá commit của cả team; thứ cần đẩy là nhánh feature."
---

## Trả lời ngắn

Merge giữ nguyên lịch sử và nối hai nhánh bằng merge commit (hoặc fast-forward). Rebase phát lại commit của mình lên đỉnh nhánh đích, thành commit mới với hash mới, lịch sử thẳng.

```mermaid
flowchart TD
  Q["Nhánh đã có người khác dùng?"] -->|"chưa: nhánh riêng"| R["Rebase lên main<br/>lịch sử thẳng"]
  Q -->|"rồi: nhánh chung"| M["Merge hoặc squash merge qua PR"]
  R --> P["Đã push trước đó?"]
  P -->|"có"| F["push --force-with-lease"]
```

**3 ý phải nói:**

1. Merge giữ lịch sử, rebase làm thẳng.
2. Rebase nhánh riêng, merge vào nhánh chung.
3. Force push bằng `--force-with-lease`.

## 1. Merge và rebase thay đổi lịch sử thế nào

Nhánh feature có hai commit D, E. Trong lúc đó `main` có thêm C.

```text
Trước:       A ─ B ─ C          (main)
                  \
                   D ─ E        (feature)
Sau merge:   A ─ B ─ C ───── M  (M có hai cha: C và E)
Sau rebase:  A ─ B ─ C ─ D' ─ E'
```

Merge tạo M và để D, E nguyên hash, đọc lại vẫn thấy hai người làm song song. Rebase chép D, E thành D', E' nằm sau C. Nội dung thay đổi như cũ, nhưng với Git đó là commit khác.

## 2. Chọn merge, rebase hay squash cho PR

Khi PR còn mở và chỉ mình bạn làm trên nhánh đó, rebase lên `main` để cập nhật. Lúc đưa vào `main` thì merge qua PR. PR nhỏ, một mục đích thì nên squash: cả PR thành một commit, sau này cần `revert` cũng gọn. PR lớn mà squash thì mất các bước trung gian, tìm commit gây lỗi sẽ khó hơn.

Nhánh có người khác đang làm cùng thì đừng rebase. Commit họ đang dựa vào sẽ bị thay bằng commit khác.

## 3. Push sau rebase bằng `--force-with-lease`

Rebase xong, remote vẫn giữ D, E cũ nên push thường không qua, phải force. Hãy dùng `git push --force-with-lease`: remote mà có commit bạn chưa thấy thì nó từ chối. `--force` trơn ghi đè hết, kể cả commit đồng đội vừa đẩy lên.

## Câu hỏi nối tiếp

- **Conflict lặp lại ở từng commit khi rebase?** Bật `git config rerere.enabled true` để Git nhớ cách giải.
- **`--force-with-lease` có hở không?** Có. IDE tự `fetch` nền thì lease vẫn khớp dù bạn chưa xem commit mới. Thêm `--force-if-includes` (Git 2.30+).
- **Bẫy:** Push bị từ chối sau rebase mà chạy `git pull` kiểu merge thì D, E cũ quay lại, mỗi thay đổi nằm trong lịch sử hai lần.
