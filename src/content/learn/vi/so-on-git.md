---
title: "Sổ ôn: Git"
goal: Nhắc lại các lệnh Git dùng hằng ngày và cách xử lý khi có xung đột.
minutes: 6
kind: sheet
---

Che cột bên phải, đọc việc cần làm ở cột bên trái rồi tự nhớ ra lệnh. Lệnh nào chưa nhớ thì gõ thử lại trong project Sổ chi tiêu.

## Các lệnh Git dùng hằng ngày

| Muốn | Gõ |
| --- | --- |
| Xem đang có gì thay đổi | `git status`, rồi `git diff` |
| Lưu thay đổi thành một commit | `git add <file>`, rồi `git commit -m "…"` |
| Xem các commit đã lưu | `git log --oneline` |
| Làm việc mới mà không đụng `main` | `git switch -c ten-nhanh` |
| Bỏ thay đổi chưa `git add` của một file | `git restore <file>` (mất hẳn, không lấy lại được) |
| Gửi nhánh lên GitHub | `git push -u origin ten-nhanh`, rồi mở pull request |
| Lấy phần mới từ GitHub về | `git switch main`, rồi `git pull` |

## Lỗi hay gặp khi dùng Git

| Viết | Kết quả | Nên làm |
| --- | --- | --- |
| Commit file chứa mật khẩu, rồi xoá ở commit sau | Mật khẩu vẫn còn trong lịch sử | Đổi mật khẩu ngay, thêm file vào `.gitignore` |
| Sửa thẳng trên `main` | Code đang làm dở lẫn với code đã xong | Mỗi việc một nhánh |

## Câu hỏi ôn tập về Git

::::deep[Hai người cùng sửa một dòng, Git báo xung đột. Git đang nói gì?]
Git thấy hai bản sửa khác nhau ở cùng một chỗ và không biết bản nào đúng. Bạn đọc cả hai, viết lại cho đúng, rồi commit.
::::

::::deep[`git pull` làm những gì?]
Tải commit mới từ remote (kho code trên GitHub) về, rồi gộp vào nhánh hiện tại.
::::

## Đẩy Sổ chi tiêu lên GitHub trước khi sang chặng sau

Đi tiếp khi code Sổ chi tiêu của bạn đã nằm trên GitHub và có ít nhất một pull request đã merge. Lúc này ứng dụng vẫn lưu dữ liệu ra file. Ở chặng sau, code Java của bạn sẽ đọc và ghi dữ liệu trong PostgreSQL, và người khác gọi được ứng dụng qua một địa chỉ web.
