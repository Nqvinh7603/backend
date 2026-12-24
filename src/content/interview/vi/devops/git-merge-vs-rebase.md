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

**Merge** giữ nguyên lịch sử, nối hai nhánh bằng **merge commit** (hoặc **fast-forward**). **Rebase** phát lại commit của mình lên đỉnh nhánh đích thành **commit mới, hash mới**, lịch sử thẳng.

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

## 1. Lịch sử trông thế nào?

Giống hai người viết tiếp cùng một câu chuyện: merge là ghép hai đoạn và ghi rõ chỗ nối; rebase là viết lại đoạn của mình như thể bắt đầu sau đoạn của người kia.

```text
Trước:       A ─ B ─ C          (main)
                  \
                   D ─ E        (feature)
Sau merge:   A ─ B ─ C ───── M  (M có hai cha: C và E)
Sau rebase:  A ─ B ─ C ─ D' ─ E'
```

## 2. Ba cách đưa code vào?

| | Merge | Rebase | Squash merge |
|---|---|---|---|
| Lịch sử | đúng thực tế, có nhánh | thẳng | một commit mỗi PR |
| Hash cũ | giữ | đổi | mất commit lẻ |

Rebase chỉ nguy hiểm khi viết lại commit **người khác đã dựa vào**.

## 3. Force push an toàn thế nào?

Rebase nhánh đã push thì phải force push. Dùng `git push --force-with-lease`: nó từ chối nếu remote có commit bạn chưa thấy, nên không xoá việc của người khác. `--force` trơn thì ghi đè bất kể.

## Câu hỏi nối tiếp

- **Conflict lặp lại ở từng commit khi rebase?** Bật `git config rerere.enabled true` để Git nhớ cách giải.
- **`--force-with-lease` có hở không?** Có: IDE tự `fetch` nền thì lease luôn khớp, bạn vẫn đè mất commit chưa xem. Thêm `--force-if-includes` (Git 2.30+).
- **Squash hợp khi nào?** PR nhỏ, một mục đích; PR lớn thì mất các bước trung gian.
- **Bẫy:** "Rebase nguy hiểm nói chung." Chỉ nguy hiểm khi viết lại lịch sử đã chia sẻ.
