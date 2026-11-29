---
title: "git clone, fetch, pull và pull --rebase khác nhau thế nào?"
level: junior
access: free
order: 120
subtopic: git
tags: [git, fetch, pull, rebase]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-object-model-commit-branch, git-reset-revert-reflog-undo]
---

## Trả lời ngắn

**`clone`** tạo repo mới ở máy mình từ remote, **một lần** khi bắt đầu. **`fetch`** tải commit, nhánh, tag mới về và cập nhật **remote-tracking branch** (`origin/main`), **không đụng** vào nhánh đang làm hay file đang sửa. **`pull`** = **fetch + merge** vào nhánh hiện tại; **`pull --rebase`** = **fetch + rebase**: phát lại commit local lên trên commit mới của remote, lịch sử thẳng, không có merge commit thừa.

## 1. Bốn lệnh làm gì với repo của bạn?

| Lệnh | Tạo repo | Cập nhật `origin/*` | Đổi nhánh đang làm | Đổi file đang sửa |
|---|---|---|---|---|
| `git clone <url>` | Có | Có | Tạo nhánh mặc định | Có (lần đầu) |
| `git fetch` | Không | Có | Không | Không |
| `git pull` | Không | Có | Merge vào | Có |
| `git pull --rebase` | Không | Có | Rebase lên trên | Có |

## 2. Khi nào fetch trước rồi mới tích hợp?

```bash
git fetch origin
git log --oneline HEAD..origin/main   # remote có gì mà mình chưa có
git diff HEAD...origin/main           # thay đổi của họ kể từ điểm rẽ nhánh
git rebase origin/main                # hoặc git merge origin/main
```

Dùng khi nhánh quan trọng, sợ conflict, hoặc muốn xem trước rồi mới quyết định.

## 3. pull và pull --rebase cho lịch sử khác nhau ra sao?

```text
Remote: A ─ B ─ C        Local: A ─ B ─ D

pull:           A ─ B ─ C ─ M     (M: merge commit "Merge branch 'main' of …")
                     \     /
                      D ──┘
pull --rebase:  A ─ B ─ C ─ D'    (D phát lại trên C, hash mới)
```

Conflict khi rebase: sửa file, `git add`, `git rebase --continue`; bỏ cuộc thì `git rebase --abort`.

## 4. Nên cấu hình mặc định thế nào?

```bash
git config --global pull.rebase true      # pull luôn rebase
git config --global rebase.autoStash true # tự cất thay đổi chưa commit rồi trả lại
```

Git bản mới **từ chối pull** với thông báo "Need to specify how to reconcile divergent branches" khi hai bên đã rẽ nhánh mà bạn chưa chọn `pull.rebase` hoặc `pull.ff`.

## Tóm tắt

- clone: lần đầu; fetch: chỉ tải về, an toàn.
- pull = fetch + merge; pull --rebase = fetch + rebase.
- Fetch trước khi muốn xem rồi mới tích hợp.
- Đặt `pull.rebase true` cho nhánh cá nhân.

## Câu hỏi nối tiếp

- **`origin/main` khác `main`?** `origin/main` là ảnh chụp nhánh trên remote ở lần fetch cuối; `main` là nhánh local của bạn.
- **Clone repo lớn trong CI cho nhanh?** `--depth 1` (shallow) hoặc `--filter=blob:none` (partial clone, tải blob khi cần).
- **Bẫy:** "`pull --rebase` an toàn trên mọi nhánh." Nó viết lại **commit local chưa push**; đừng rebase những commit người khác đã dựa vào.

::::deep[Push bị từ chối vì remote đã đi trước]
`! [rejected] main -> main (fetch first)` nghĩa là remote có commit mình chưa có. Đúng cách: `git pull --rebase` (hoặc fetch rồi rebase), chạy lại test, rồi `git push`. Đừng phản xạ `git push --force`: nó xoá commit của người khác trên remote. Nếu nhánh của riêng bạn và đã rebase thật, dùng `--force-with-lease` để không ghi đè thứ mình chưa thấy.
::::
