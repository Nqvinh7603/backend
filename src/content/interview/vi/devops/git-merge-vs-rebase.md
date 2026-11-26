---
title: "Merge và rebase khác nhau thế nào? Khi nào dùng squash, khi nào force push an toàn?"
level: mid
access: free
order: 20
tags: [git, merge, rebase]
posts: [git-branching-merge-rebase]
related: [git-object-model-commit-branch, git-branching-strategy-trunk-vs-gitflow]
---

## Trả lời ngắn

Merge giữ nguyên lịch sử và nối hai nhánh bằng một merge commit (hoặc fast-forward nếu nhánh đích chưa đi tiếp). Rebase phát lại các commit của nhánh mình lên đỉnh nhánh đích, tạo commit mới với hash mới, cho lịch sử thẳng. Quy tắc: rebase nhánh riêng chưa ai dùng, merge (hoặc squash merge qua PR) khi đưa vào nhánh chung, và chỉ force push bằng `--force-with-lease`.

## Giải thích sâu

### Fast-forward và merge commit

Nếu `main` không có commit mới kể từ lúc tách nhánh, Git chỉ dịch con trỏ `main` tới đỉnh feature (fast-forward). Nếu cả hai đã đi tiếp, Git tạo merge commit có hai parent. `--no-ff` ép tạo merge commit để giữ dấu vết feature.

### Conflict

Conflict xảy ra khi hai bên sửa cùng vùng dòng (hoặc một bên xoá file bên kia sửa). Git đánh dấu bằng `<<<<<<<`, `=======`, `>>>>>>>`; sửa tay, chạy test, `git add` rồi `git commit` (merge) hoặc `git rebase --continue`. Với rebase, conflict có thể lặp lại ở từng commit; `git rerere` nhớ cách giải đã dùng.

### So sánh

| | Merge | Rebase | Squash merge |
|---|---|---|---|
| Lịch sử | Đúng thực tế, có nhánh | Thẳng | Một commit/PR |
| Hash cũ | Giữ | Đổi | Mất commit lẻ |
| Rủi ro | Lịch sử rối | Viết lại commit đã chia sẻ | Mất chi tiết, `git bisect` thô hơn |

### Force push

Sau rebase phải force push. `--force` ghi đè bất kể remote có gì; `--force-with-lease` chỉ ghi đè nếu remote vẫn ở đúng commit mình thấy lần fetch cuối, nên không xoá mất commit đồng nghiệp vừa push.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: "golden rule" — không rebase commit đã nằm trên nhánh chung người khác đang dựa vào.
- `git pull --rebase` cho nhánh local giúp tránh merge commit "Merge branch main into main" vô nghĩa.
- Squash merge hợp với PR nhỏ, một mục đích; PR lớn nên giữ commit có nghĩa hoặc chia nhỏ PR.
- Lưu ý: `--force-with-lease` mất tác dụng nếu IDE tự fetch nền; thêm `--force-if-includes` (Git 2.30+).
- **Hiểu lầm thường gặp:** rebase "nguy hiểm" nói chung; nguy hiểm chỉ khi viết lại lịch sử đã chia sẻ.
