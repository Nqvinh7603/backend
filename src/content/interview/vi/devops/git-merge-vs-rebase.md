---
title: "Merge và rebase khác nhau thế nào? Khi nào dùng squash, khi nào force push an toàn?"
level: mid
access: free
order: 160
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

1. Merge giữ **lịch sử thật**; rebase cho **lịch sử thẳng** nhưng **đổi hash**; squash gom một PR thành một commit.
2. **Rebase nhánh riêng**, **merge/squash khi vào nhánh chung**; rebase chỉ nguy hiểm khi viết lại lịch sử **đã chia sẻ**.
3. Force push chỉ bằng **`--force-with-lease`**; conflict lặp lại khi rebase thì bật **`rerere`**.

## 1. Fast-forward và merge commit khác gì?

- `main` không có commit mới từ lúc tách nhánh: Git chỉ **dịch con trỏ** `main` tới đỉnh feature (fast-forward).
- Cả hai đã đi tiếp: Git tạo **merge commit có hai parent**.
- `--no-ff` ép tạo merge commit để giữ dấu vết feature.

## 2. Ba cách đưa code vào so với nhau?

| | Merge | Rebase | Squash merge |
|---|---|---|---|
| Lịch sử | Đúng thực tế, có nhánh | Thẳng | Một commit/PR |
| Hash cũ | Giữ | Đổi | Mất commit lẻ |
| Rủi ro | Lịch sử rối | Viết lại commit đã chia sẻ | Mất chi tiết, `git bisect` thô hơn |

## 3. Xử lý conflict thế nào?

- Conflict khi hai bên sửa **cùng vùng dòng** (hoặc một bên xoá file bên kia sửa).
- Git đánh dấu `<<<<<<<`, `=======`, `>>>>>>>`; sửa tay, chạy test, `git add`, rồi `git commit` (merge) hoặc `git rebase --continue`.
- Rebase có thể gặp conflict lặp lại ở từng commit; **`git rerere`** nhớ cách giải đã dùng.

## 4. Force push an toàn thế nào?

```bash
git push --force-with-lease --force-if-includes
```

- `--force` ghi đè bất kể remote có gì.
- `--force-with-lease` chỉ ghi đè nếu remote **vẫn ở đúng commit mình thấy** lần fetch cuối.
- `--force-if-includes` (Git 2.30+) bù cho trường hợp IDE **tự fetch nền** làm lease mất tác dụng.

## Câu hỏi nối tiếp

- **"Golden rule" của rebase?** Không rebase commit đã nằm trên nhánh chung người khác đang dựa vào.
- **Tránh merge commit vô nghĩa khi pull?** `git pull --rebase` cho nhánh local.
- **Bẫy:** "Rebase nguy hiểm nói chung." Nguy hiểm chỉ khi viết lại lịch sử đã chia sẻ.

::::deep[Khi nào squash, khi nào giữ commit]
Squash merge hợp với **PR nhỏ, một mục đích**: lịch sử `main` thành một dòng mỗi thay đổi, dễ revert. PR lớn mà squash thì mất các bước trung gian, `git bisect` chỉ chỉ ra "PR này" chứ không chỉ ra commit nào; khi đó nên giữ commit có nghĩa (dọn bằng interactive rebase trước khi merge) hoặc chia PR nhỏ hơn.
::::

::::deep[Lịch sử trông thế nào sau merge và sau rebase]
```text
Trước:         A ─ B ─ C          (main)
                    \
                     D ─ E        (feature)

Sau merge:     A ─ B ─ C ───── M  (main; M có hai parent: C và E)
                    \         /
                     D ─ E ──┘

Sau rebase:    A ─ B ─ C ─ D' ─ E'   (feature phát lại trên C; D', E' là commit mới)
```

Rebase xong, đưa vào `main` chỉ còn là fast-forward. D và E cũ vẫn nằm trong reflog một thời gian nếu cần cứu.
::::
