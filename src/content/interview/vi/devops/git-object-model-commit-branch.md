---
title: "Git lưu dữ liệu thế nào? Commit, branch, staging area và HEAD thực chất là gì?"
level: junior
access: free
order: 110
subtopic: git
tags: [git, internals]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-reset-revert-reflog-undo]
quiz:
  question: "Tạo một branch mới trong repo 2 GB gần như tức thì. Vì sao?"
  options:
    - "Git chỉ copy những file đã đổi so với branch hiện tại"
    - "Branch chỉ là một file nhỏ chứa hash của một commit"
    - "Git tạo branch trước rồi copy dữ liệu dần ở chế độ nền"
    - "Git lưu repo dạng diff nên copy cả repo rất nhanh"
  answer: 1
  why: "Branch là con trỏ: một file nhỏ trong `refs/heads/` chứa hash commit mới nhất, nên tạo branch không copy dữ liệu. Commit lưu snapshot (blob, tree), không lưu diff; delta trong packfile chỉ là tối ưu lưu trữ."
---

## Trả lời ngắn

Git là **kho object định địa chỉ theo hash**: **blob** chứa nội dung file, **tree** liệt kê một thư mục, **commit** trỏ tới tree gốc cùng parent. **Branch** chỉ là **file nhỏ chứa hash** commit mới nhất; **HEAD** trỏ tới branch đang đứng.

```mermaid
flowchart TD
  H["HEAD"] --> B["refs/heads/main"]
  B --> C2["commit c2"]
  C2 -->|"parent"| C1["commit c1"]
  C2 --> T["tree gốc"]
  T --> F["blob: nội dung file"]
```

**3 ý phải nói:**

1. **Blob, tree, commit** đều là object định địa chỉ theo hash; file không đổi thì **dùng lại blob cũ**.
2. Commit lưu **snapshot**, không lưu diff; delta trong packfile chỉ là **tối ưu lưu trữ**.
3. **Branch là con trỏ**, HEAD trỏ tới branch; **detached HEAD** thì commit mới cần một branch để không bị gc dọn.

## 1. Commit lưu snapshot hay diff?

- **Snapshot** toàn bộ cây thư mục.
- File không đổi thì tree mới **trỏ lại đúng blob cũ** (cùng hash), nên repo không phình theo số commit.
- Khi `git gc` đóng gói vào **packfile**, Git mới nén delta giữa các object giống nhau.

```bash
git cat-file -p HEAD        # xem commit: tree, parent, author, message
git cat-file -p HEAD^{tree} # xem tree: danh sách blob và tree con
```

## 2. Branch và HEAD là gì?

- `refs/heads/main` chứa **một hash 40 ký tự** (SHA-1); commit mới chỉ dịch con trỏ này, nên **tạo branch gần như miễn phí**.
- HEAD bình thường trỏ tới branch (`ref: refs/heads/main`).
- Checkout thẳng một commit hay tag: HEAD trỏ tới hash → **detached HEAD**. Xem code thì không sao; commit tạo lúc đó không thuộc branch nào và **có thể bị gc dọn** nếu không `git switch -c` để giữ.

## 3. Staging area để làm gì?

- Chọn lọc thay đổi nào vào commit: `git add -p` chọn **từng đoạn**.
- Tách một đống sửa đổi thành **nhiều commit có nghĩa**.

## 4. Git khác GitHub thế nào?

- **Git**: công cụ quản lý phiên bản phân tán, chạy local.
- **GitHub/GitLab**: dịch vụ host repo kèm pull request, review, CI, phân quyền.

## Câu hỏi nối tiếp

- **Hash commit tính từ gì?** Tree, parent, tác giả, thời gian, message; đổi bất kỳ thứ gì là commit mới, nên rebase/amend luôn ra hash mới.
- **Object model giúp hiểu gì?** Vì sao rebase "viết lại lịch sử" và vì sao reflog cứu được commit "mất".
- **Git là gì, nói trong một câu?** Hệ quản lý phiên bản **phân tán**: mỗi máy có đủ lịch sử, mỗi commit là một mốc xem lại, so sánh, quay về được, thay cho kiểu copy `project-final-v2`.
- **Bẫy:** "Commit lưu diff so với commit trước." Thực ra lưu snapshot.

::::deep[SHA-256 và reftable]
Repo mặc định dùng SHA-1 (40 ký tự) và lưu ref dạng file (backend `files`). Git đã hỗ trợ repo SHA-256 (64 ký tự) và backend ref `reftable`. Tài liệu BreakingChanges của Git ghi Git 3.0 sẽ đổi mặc định cho repo mới sang hai thứ này; tới 11/2026 Git 3.0 chưa phát hành và tài liệu đó chưa ghi ngày phát hành. Dùng thử ngay: `git init --ref-format=reftable`, `git init --object-format=sha256`. Với người dùng, khái niệm không đổi: branch vẫn là tên trỏ tới một hash.
::::

::::deep[Luồng làm việc hằng ngày trong một team]
```bash
git switch main && git pull --rebase          # lấy code mới nhất
git switch -c feature/login                   # nhánh riêng cho việc này
git add -p && git commit -m "Add login form"  # commit nhỏ, có nghĩa
git push -u origin feature/login              # đẩy lên, mở pull request
```

`git switch` / `git restore` (từ Git 2.23) tách hai việc mà `git checkout` từng gánh chung: đổi nhánh và khôi phục file. Code vào `main` qua pull request có review và CI, không push thẳng.
::::
