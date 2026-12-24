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

Conflict xảy ra khi hai nhánh **sửa cùng chỗ**. Mở file, **hiểu cả hai thay đổi**, viết bản kết hợp, xoá marker, **build và chạy test**, rồi `git add`.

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

## 1. Đọc marker thế nào?

Giống hai người cùng sửa một câu trong tài liệu: bạn phải đọc cả hai rồi viết câu cuối.

```text
<<<<<<< HEAD
BigDecimal fee = shipping.fee(cart);                 // nhánh của bạn
=======
BigDecimal fee = shipping.fee(cart, customer.tier()); // main
>>>>>>> origin/main
```

Bản đúng thường gộp cả hai ý, không phải chọn một bên. Bật `git config merge.conflictStyle zdiff3` (Git 2.35+, bản cũ dùng `diff3`) để thấy thêm bản gốc chung, dễ đoán ý mỗi bên.

## 2. Mẹo giảm conflict

- Kéo `main` vào nhánh thường xuyên, giữ PR nhỏ.
- Không trộn format lại cả file với thay đổi logic.
- File sinh tự động, lock file: đừng sửa tay, chạy lại lệnh sinh.

## Câu hỏi nối tiếp

- **Đang rebase thì khác gì?** Sửa xong từng commit thì `git add` rồi `git rebase --continue`; muốn bỏ thì `git rebase --abort`. Hai phía bị đảo: khi rebase, `ours` là nhánh đích (`main`), `theirs` là commit của bạn.
- **Merge không conflict mà build vẫn hỏng?** Conflict ngữ nghĩa: một bên đổi tên hàm, bên kia thêm chỗ gọi tên cũ. Git không thấy; chỉ build và test bắt được.
- **Conflict do AI tự giải?** Đọc lại diff như code mới và chạy test; AI hay giữ một bên, bỏ mất bên kia.
- **Bẫy:** "Chọn 'Accept ours' cho nhanh." Bạn vừa xoá thay đổi của đồng nghiệp mà không ai biết.
