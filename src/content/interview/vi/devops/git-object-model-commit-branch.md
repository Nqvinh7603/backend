---
title: "Git lưu dữ liệu thế nào? Commit, branch, staging area và HEAD thực chất là gì?"
level: junior
access: free
order: 10
tags: [git, internals]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-reset-revert-reflog-undo]
---

## Trả lời ngắn

Git là một kho object định địa chỉ theo nội dung (hash): blob chứa nội dung file, tree chứa danh sách file của một thư mục, commit trỏ tới một tree gốc cùng parent, tác giả và message. Branch chỉ là một file nhỏ chứa hash của commit mới nhất, còn HEAD trỏ tới branch đang đứng. Staging area (index) là bản nháp của commit tiếp theo.

## Giải thích sâu

### Snapshot, không phải diff

Mỗi commit lưu snapshot toàn bộ cây thư mục, nhưng file không đổi thì tree mới trỏ lại đúng blob cũ (cùng hash), nên repo không phình theo số commit. Khi `git gc` đóng gói vào packfile, Git mới nén delta giữa các object giống nhau, nên trên đĩa vẫn rất gọn.

### Branch và HEAD

- `refs/heads/main` chứa một hash 40 ký tự (SHA-1, backend lưu ref mặc định `files`); commit mới chỉ làm con trỏ này dịch tới. Vì thế tạo branch gần như miễn phí. Git 3.0 dự kiến đổi mặc định sang SHA-256 (64 ký tự) và backend `reftable`, chưa có ngày phát hành.
- HEAD bình thường trỏ tới một branch (`ref: refs/heads/main`). Khi checkout thẳng một commit hay tag, HEAD trỏ tới hash: đó là detached HEAD. Không nguy hiểm khi chỉ xem code; nhưng commit tạo ra lúc đó không thuộc branch nào và có thể bị gc dọn nếu không `git switch -c` để giữ lại.

### Staging area

Index cho phép chọn lọc thay đổi nào vào commit (`git add -p` chọn từng đoạn), tách một đống sửa đổi thành nhiều commit có nghĩa.

### Git và GitHub

Git là công cụ quản lý phiên bản phân tán chạy local; GitHub/GitLab là dịch vụ host repo kèm pull request, review, CI, phân quyền.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Commit hash được tính từ gì?" — từ nội dung tree, parent, tác giả, thời gian, message; đổi bất kỳ thứ gì là ra commit mới, nên rebase/amend luôn tạo hash mới.
- Ý ghi điểm: hiểu object model giải thích được vì sao rebase "viết lại lịch sử" và vì sao reflog cứu được commit "mất".
- Lệnh `git cat-file -p HEAD` giúp nhìn tận mắt commit, tree, blob.
- **Hiểu lầm thường gặp:** commit lưu diff so với commit trước; thực ra lưu snapshot, delta chỉ là tối ưu lưu trữ.
