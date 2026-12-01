---
title: "Push code lên remote bị reject thì xử lý thế nào?"
level: junior
access: free
order: 130
subtopic: git
tags: [git, push, force-with-lease]
posts: [git, git-branching-merge-rebase]
related: [git-clone-fetch-pull-rebase, git-merge-vs-rebase, git-reset-revert-reflog-undo]
quiz:
  question: "Push lên nhánh chung bị reject với `non-fast-forward`. Bước xử lý đúng là gì?"
  options:
    - "`git push --force`, vì remote đang giữ lịch sử cũ hơn"
    - "Xoá nhánh local, clone lại repo rồi copy code sang"
    - "Đổi tên nhánh local rồi push lên dưới tên mới"
    - "`git pull --rebase`, chạy lại test, rồi push lại"
  answer: 3
  why: "Non-fast-forward nghĩa là remote đã có commit bạn chưa có; lấy về bằng `pull --rebase`, test lại rồi push. Force push lên nhánh chung xoá mất commit của người khác."
---

## Trả lời ngắn

**Đọc thông báo lỗi trước**: hay gặp nhất là **remote có commit bạn chưa có** (`non-fast-forward`), sửa bằng `git pull --rebase`, chạy test, push lại. Các nguyên nhân khác: **nhánh được bảo vệ**, **hook server**, **quyền**, **file quá lớn**.

```mermaid
flowchart TD
  E["push bị rejected"] --> M{"Thông báo nói gì?"}
  M -->|"non-fast-forward"| P["pull --rebase, test, push"]
  M -->|"protected branch"| B["Push nhánh riêng, mở PR"]
  M -->|"hook declined"| H["Đọc dòng remote: phía trên"]
  M -->|"403, Large files"| A["Sửa quyền / dùng Git LFS"]
```

**3 ý phải nói:**

1. **Non-fast-forward**: remote đã đi tiếp; `pull --rebase` (hoặc fetch + merge), **chạy lại test**, rồi push.
2. Chỉ **`--force-with-lease`** trên **nhánh của riêng mình** sau rebase; không bao giờ `--force` lên nhánh chung.
3. Nhánh chung lỡ có commit sai: **`git revert`**, không viết lại lịch sử.

## 1. "Non-fast-forward" nghĩa là gì?

```text
remote main:  A ─ B ─ C        (đồng nghiệp đã push C)
local main:   A ─ B ─ D        (bạn commit D trên B)
git push  →  ! [rejected] main -> main (fetch first)
```

Push chỉ được nhận khi nó **chỉ thêm commit vào đầu nhánh** (fast-forward). Nhận D thì C bị mất, nên Git từ chối.

```bash
git pull --rebase origin main   # phát lại D lên trên C → A-B-C-D'
# conflict: sửa file, git add, git rebase --continue
./mvnw test                     # code của bạn giờ chạy trên nền mới
git push
```

## 2. Các nguyên nhân khác đọc ra sao?

| Thông báo | Nguyên nhân | Xử lý |
|---|---|---|
| `protected branch`, `GH006` | Nhánh cấm push thẳng | Push nhánh riêng, mở PR |
| `pre-receive hook declined` | Hook server: thiếu review, sai format commit, quét thấy secret | Đọc dòng `remote:` phía trên |
| `Permission denied`, `403` | Sai tài khoản, token hết hạn, thiếu quyền ghi | Kiểm `git remote -v`, credential |
| `GH001: Large files` | File trên giới hạn (GitHub: 100 MB) | Bỏ file khỏi lịch sử, dùng Git LFS |

## 3. Khi nào được force push?

- Chỉ trên **nhánh của riêng bạn** đã rebase hoặc sửa commit (`amend`, squash).
- Dùng **`git push --force-with-lease`**: chỉ ghi đè nếu remote **vẫn đúng như lần fetch cuối** của bạn; ai đó đã push thêm thì bị từ chối thay vì xoá commit của họ. Thêm `--force-if-includes` để vá kẽ hở khi IDE tự fetch nền; chi tiết ở câu [Merge và rebase khác nhau thế nào](/interview/devops/git-merge-vs-rebase/).
- Nhánh chung (`main`, `develop`): **không force**; sửa bằng `git revert`.

## Câu hỏi nối tiếp

- **Lỡ `--force` xoá commit của người khác?** Họ vẫn có commit ở máy họ; hoặc tìm hash trong `git reflog` của ai đã có nó, rồi push lại.
- **Secret bị quét chặn khi push?** Đừng chỉ xoá trong commit mới; sửa commit chứa secret (rebase), và **thu hồi secret** vì có thể đã lộ.
- **Bẫy:** "`pull` lỗi thì `push -f` cho nhanh." Đó là cách nhanh nhất để xoá công việc của đồng nghiệp.
