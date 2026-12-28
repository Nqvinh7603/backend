---
status: hidden
title: "Push code lên remote bị reject thì xử lý thế nào?"
level: junior
access: pro
order: 140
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
  wrong:
    - "Remote đang có commit mới của người khác chứ không phải lịch sử cũ. Force push sẽ xoá các commit đó."
    - "Tốn công và dễ chép đè lên thay đổi của người khác. `git pull --rebase` làm việc đó trong một lệnh."
    - "Code của bạn nằm ở một nhánh khác, nhánh chung vẫn chưa có. Sớm muộn vẫn phải tích hợp."
---

## Trả lời ngắn

Đọc dòng lỗi trước. Hay gặp nhất là remote có commit bạn chưa có (`non-fast-forward`): `git pull --rebase`, chạy test, push lại. Còn lại là nhánh được bảo vệ, hook server, quyền hoặc file quá lớn.

```mermaid
flowchart TD
  E["push bị rejected"] --> M{"Thông báo nói gì?"}
  M -->|"non-fast-forward"| P["pull --rebase, test, push"]
  M -->|"protected branch"| B["Push nhánh riêng, mở PR"]
  M -->|"hook declined"| H["Đọc dòng remote: phía trên"]
  M -->|"403, Large files"| A["Sửa quyền / dùng Git LFS"]
```

**3 ý phải nói:**

1. Đọc lỗi trước khi làm gì.
2. Non-fast-forward: `pull --rebase`, test, push lại.
3. Không force push nhánh chung.

## 1. Lỗi `fetch first` và `non-fast-forward`

Dòng `! [rejected] main -> main (fetch first)` nghĩa là remote có commit mà máy bạn chưa tải về. Nếu đã fetch rồi mà vẫn push thì chữ trong ngoặc đổi thành `non-fast-forward`, nguyên nhân y hệt:

```text
remote main:  A ─ B ─ C        (đồng nghiệp đã push C)
local main:   A ─ B ─ D        (bạn commit D trên B)
```

Nhận push này thì nhánh trên remote mất C, nên Git từ chối. Lấy C về, đặt D lên trên rồi đẩy lại:

```bash
git pull --rebase origin main   # D phát lại lên trên C
./mvnw test                     # code của bạn giờ chạy trên nền mới
git push
```

Đừng bỏ bước test. Hai người sửa hai file khác nhau thì không có conflict, nhưng ghép lại vẫn có thể hỏng.

## 2. Các lỗi push khác và cách xử lý

| Thông báo | Nguyên nhân | Xử lý |
|---|---|---|
| `protected branch` | nhánh cấm push thẳng | push nhánh riêng, mở PR |
| `pre-receive hook declined` | hook server chặn (thấy secret, sai format) | đọc dòng `remote:` |
| `Permission denied`, `403` | sai tài khoản, token hết hạn | kiểm credential |
| `Large files` | file quá 100 MB trên GitHub | gỡ file khỏi các commit chưa push (amend, rebase), rồi dùng Git LFS |

## 3. Khi nào được force push

Sau khi rebase một nhánh chỉ mình bạn dùng, push thường sẽ bị từ chối và force là đúng. Dùng `--force-with-lease`, lý do nằm ở câu [Merge và rebase khác nhau thế nào](https://steelreed.com/interview/devops/git-merge-vs-rebase/).

## Câu hỏi nối tiếp

- **Lỡ `--force` xoá commit người khác?** Máy họ vẫn còn commit đó; tìm trong `git reflog` rồi push lại.
- **Bị chặn vì có secret?** Sửa commit chứa secret và thu hồi luôn secret đó, vì có thể đã lộ.
- **Bẫy:** Thấy `pull` báo conflict liền `push -f` cho xong thì commit C của đồng nghiệp biến mất khỏi `main`, và có khi hôm sau mới có người nhận ra.
