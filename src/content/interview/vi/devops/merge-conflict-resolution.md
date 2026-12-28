---
status: hidden
title: "Gặp merge conflict khi cập nhật nhánh: đọc conflict marker và xử lý an toàn thế nào?"
level: junior
access: pro
order: 150
subtopic: git
tags: [git, merge-conflict, merge, rebase]
posts: [git-branching-merge-rebase]
related: [feature-branch-flow-commit-messages, git-merge-vs-rebase, git-push-rejected-fix]
quiz:
  question: "Bạn vừa xoá hết conflict marker trong `OrderService.java`. Bước tiếp theo đúng nhất?"
  options:
    - "`git push --force` ngay cho kịp"
    - "Chọn \"Accept theirs\" cho mọi file còn lại cho nhanh"
    - "Commit luôn, CI sẽ báo nếu có gì sai"
    - "Build và chạy test, rồi mới `git add` và hoàn tất merge"
  answer: 3
  why: "Hết marker chỉ nghĩa là Git hết thắc mắc, chưa chắc logic đúng: hai thay đổi có thể đè lên nhau. Build và test ở máy trước, rồi mới `git add` và commit hay `rebase --continue`."
  wrong:
    - "Merge còn chưa xong và chưa kiểm; force push còn có thể ghi đè commit của người khác."
    - "Accept theirs vứt hết thay đổi phía mình ở các file đó mà không đọc."
    - "Hết marker chưa chắc code còn build được. Kiểm ở máy mất vài phút, đợi CI báo thì chậm và làm đỏ nhánh."
---

## Trả lời ngắn

Hai nhánh sửa cùng chỗ thì Git dừng lại hỏi bạn. Đọc cả hai bản, viết bản đúng, xoá marker, build và test rồi `git add`.

```mermaid
flowchart TD
  A["git merge origin/main"] --> B["Conflict trong file"]
  B --> C["Đọc cả hai phía, hỏi tác giả nếu cần"]
  C --> D["Viết bản kết hợp, xoá marker"]
  D --> E["Build + test"]
  E --> F["git add, commit"]
```

**3 ý phải nói:**

1. Hiểu ý cả hai bên trước khi sửa.
2. Hết marker chưa phải là đúng.
3. Rối quá thì `--abort` làm lại.

## 1. Git để cả hai bản trong file

Chạy `git merge origin/main`, Git dừng giữa chừng và ghi thế này vào `OrderService.java`:

```text
<<<<<<< HEAD
BigDecimal fee = shipping.fee(cart);                 // nhánh của bạn
=======
BigDecimal fee = shipping.fee(cart, customer.tier()); // main
>>>>>>> origin/main
```

Phần trên `=======` là của bạn, phần dưới là của `main`. Ở `main` đã có người đưa hạng khách hàng vào cách tính phí ship. Giữ dòng của mình thì code có thể vẫn chạy, nhưng khách hạng cao mất ưu đãi. Vì vậy phải biết mỗi bên định làm gì rồi viết một bản giữ được cả hai, chỗ nào không rõ thì hỏi người viết.

Bật `git config merge.conflictStyle zdiff3` (Git 2.35+, bản cũ dùng `diff3`) để thấy thêm bản gốc trước khi hai bên sửa.

## 2. Xoá hết marker rồi build và test

Git không biết code có biên dịch được không. Build và chạy test ở máy trước, xanh rồi mới `git add` và `git commit`. Nếu lỡ sửa rối quá, `git merge --abort` đưa nhánh về như trước khi merge.

## 3. Để lần sau ít conflict hơn

- Kéo `main` vào nhánh thường xuyên và giữ PR nhỏ.
- Format lại cả file thì tách PR riêng.
- Lock file và file sinh tự động: chạy lại lệnh sinh, đừng sửa tay.

## Câu hỏi nối tiếp

- **Đang rebase thì khác gì?** Sửa xong mỗi commit thì `git add` rồi `git rebase --continue`. Hai phía đảo nhau: `ours` là `main`, `theirs` là commit của bạn.
- **Merge không conflict mà build hỏng?** Một bên đổi tên hàm, bên kia thêm chỗ gọi tên cũ. Git không thấy, chỉ build và test bắt được.
- **Bẫy:** Bấm "Accept ours" cho nhanh là xoá phần đồng nghiệp vừa làm, và thường tới lúc lên production mới có người nhận ra.
