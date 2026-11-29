---
title: "Push code lên remote bị reject thì xử lý thế nào?"
level: junior
access: free
order: 130
subtopic: git
tags: [git, push, force-with-lease]
posts: [git, git-branching-merge-rebase]
related: [git-clone-fetch-pull-rebase, git-merge-vs-rebase, git-reset-revert-reflog-undo]
---

## Trả lời ngắn

**Đọc thông báo lỗi trước**, vì "rejected" có nhiều nguyên nhân. Hay gặp nhất là **remote đã có commit mà bạn chưa có** (`fetch first` / `non-fast-forward`): `git pull --rebase` (hoặc fetch rồi merge), chạy lại test, push lại. Các trường hợp khác: **nhánh được bảo vệ**, **hook phía server** từ chối, **không có quyền**, **file quá lớn**. Chỉ dùng **`--force-with-lease`** cho nhánh của riêng mình sau khi rebase; không bao giờ `--force` lên nhánh chung.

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
- Dùng **`git push --force-with-lease`**: chỉ ghi đè nếu remote **vẫn đúng như lần fetch cuối** của bạn; ai đó đã push thêm thì bị từ chối thay vì xoá commit của họ.
- Nhánh chung (`main`, `develop`): **không force**; sửa bằng `git revert`.

## Tóm tắt

- Đọc thông báo: fetch first, protected, hook, quyền, file lớn.
- Non-fast-forward: `pull --rebase`, chạy test, push.
- `--force-with-lease` thay `--force`, chỉ trên nhánh riêng.
- Nhánh chung: revert, không viết lại lịch sử.

## Câu hỏi nối tiếp

- **Lỡ `--force` xoá commit của người khác?** Họ vẫn có commit ở máy họ; hoặc tìm hash trong `git reflog` của ai đã có nó, rồi push lại.
- **Secret bị quét chặn khi push?** Đừng chỉ xoá trong commit mới; sửa commit chứa secret (rebase), và **thu hồi secret** vì có thể đã lộ.
- **Bẫy:** "`pull` lỗi thì `push -f` cho nhanh." Đó là cách nhanh nhất để xoá công việc của đồng nghiệp.

::::deep[Vì sao --force-with-lease vẫn có kẽ hở, và --force-if-includes]
`--force-with-lease` so remote với **remote-tracking branch** (`origin/feature`) của bạn. Nếu một công cụ (IDE) tự chạy `git fetch` ở nền, `origin/feature` đã cập nhật commit mới của người khác dù bạn chưa từng xem; lease vẫn "khớp" và force push xoá commit đó.

Git 2.30 thêm **`--force-if-includes`**: kiểm thêm rằng commit ở đầu remote đã **nằm trong lịch sử local** của bạn (qua reflog), tức bạn thật sự đã tích hợp nó.

```bash
git push --force-with-lease --force-if-includes
git config --global push.useForceIfIncludes true   # bật mặc định
```
::::
