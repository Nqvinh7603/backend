---
title: "Git trong team: branch, merge hay rebase, conflict, reflog và Pull Request"
description: "Một nhánh sống ba tuần, gộp xong thì mất khuyến mãi, hôm sau hai commit của đồng nghiệp biến mất. Đi theo một nhánh từ lúc tạo tới lúc gộp để biết khi nào rebase, khi nào merge, và gỡ thế nào khi lỡ tay."
date: 2026-11-17
area: devops-tooling
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [branching-strategy, merge-vs-rebase, merge-conflict, reflog, git-bisect, pull-request]
---

> Cụm bài **Git**: [1. Commit và object model](/posts/git) · **2. Branching, merge, rebase và PR**

:::summary
Nhánh càng để lâu thì gộp càng dễ sai, và Git chỉ biết so từng dòng nên gộp xong phải chạy test. Commit chưa ai dùng thì rebase hay sửa lại tuỳ ý, commit đã có người khác kéo về thì chỉ thêm mới bằng merge hoặc revert. Lỡ tay xoá mất commit thì reflog thường cứu được.
:::

::::sheet
### Tạo và đặt tên branch trong Git
**Branch** là con trỏ tới một commit, nên tạo và xoá gần như không tốn gì. Mỗi người làm trên branch riêng rồi gộp lại sau.

- Tạo và chuyển nhánh: `git switch -c feature/BK-123-search`
- Đặt tên theo loại việc: `feature/`, `fix/`, `chore/`
- Thêm mã ticket để dễ tra cứu

### Phân biệt fast-forward và merge commit
Nhánh đích chưa có commit mới thì Git chỉ dời con trỏ, gọi là **fast-forward**. Cả hai nhánh có commit mới, hoặc bạn thêm `--no-ff`, thì Git tạo merge commit có hai cha.

```mermaid
flowchart TD
  A["git merge feature"] --> B{"main có commit mới?"}
  B -->|không| C["Fast-forward: dời con trỏ"]
  B -->|có| D["Merge commit hai cha"]
  D --> E{"Sửa cùng vùng dòng?"}
  E -->|có| F["Conflict: sửa tay, build, test"]
```

### Phân biệt merge và rebase
Merge giữ nguyên commit của hai bên và nối chúng lại. **Rebase** chép commit của bạn ra sau nhánh đích với hash mới, nên lịch sử là một đường thẳng.

| | Merge | Rebase |
| --- | --- | --- |
| Viết lại commit | Không | Có, hash mới |
| Nhánh nhiều người dùng | An toàn | Không nên dùng |
| Giải quyết conflict | Một lần | Có thể ở từng commit |

### Hoàn tác bằng git revert, git reset và git reflog
Trên nhánh chung, dùng `revert` để thêm một commit làm ngược lại commit sai. `reset` viết lại lịch sử nên chỉ dùng trên nhánh riêng. **Reflog** ghi mọi lần HEAD di chuyển.

- `reset --soft`: giữ staging và file
- `reset --mixed` (mặc định): bỏ staging, giữ file
- `reset --hard`: bỏ staging, ghi đè file
- Mất commit: tìm hash trong `git reflog` rồi tạo branch tại đó

### Chọn GitHub Flow, trunk-based hay Git Flow
Web deploy thường xuyên thì dùng GitHub Flow, gộp code nhiều lần mỗi ngày thì dùng trunk-based. Phải duy trì nhiều phiên bản cùng lúc thì dùng Git Flow.

| Chiến lược | Hợp với | Cần lưu ý |
| --- | --- | --- |
| Git Flow | App điện thoại, thư viện, on-premise | Nhánh để lâu, nhiều conflict |
| GitHub Flow | Web app deploy thường xuyên | Cần CI tốt |
| Trunk-based | Team deploy nhiều lần mỗi ngày | Cần test đáng tin, feature flag |

### Ghi nhớ
- Nên gộp branch sau một hai ngày, để lâu dễ conflict.
- Giải quyết conflict xong phải build và chạy test.
- Không rebase commit đã push lên nhánh người khác dùng.
- Trên nhánh chung, dùng revert thay cho reset.
### Điểm phỏng vấn
- Merge khác rebase thế nào? → Merge giữ nguyên commit cũ, rebase tạo commit mới.
- `--force-with-lease` khác `--force` thế nào? → Nó từ chối push nếu remote có commit bạn chưa thấy.
- Tìm commit gây bug trong 500 commit? → Dùng `git bisect`, mất khoảng 9 bước.
### Lỗi thường gặp
- Xoá hết dấu conflict rồi bỏ qua bước chạy test.
- Quên rằng khi rebase, "ours" và "theirs" đổi chỗ.
- Tưởng reflog lấy lại được thay đổi chưa từng commit.
::::

Hai người cùng sửa hàm `totalPrice`, mỗi người trên một nhánh, và cả hai nhánh để ba tuần mới gộp. Git báo xung đột (conflict) ở 12 file. Sửa xong hết, build xanh, đưa lên chạy thì giá không còn trừ khuyến mãi nữa. Hôm sau lại có người muốn quay về bản cũ, gõ `git reset --hard` rồi `git push --force` lên nhánh release. Hai commit của đồng nghiệp biến mất khỏi server.

Nhánh (branch) là một đường làm việc riêng, để bạn sửa mà chưa đụng tới code chung ở `main`. Bài này đi theo một nhánh từ lúc tạo tới lúc gộp, và chỉ cách tránh cả hai sự cố trên.

## Tạo nhánh, rebase và mở pull request

```bash
git fetch                                  # tải commit mới về, chưa đụng tới code của bạn
git switch -c feature/BK-123-coupon --no-track origin/main   # nhánh mới từ main mới nhất
git fetch && git rebase origin/main        # mỗi sáng, và trước khi mở PR
# conflict: sửa file, xoá marker, rồi
git add src/Pricing.java && git rebase --continue
./mvnw -q test                             # resolve xong luôn build và test
git rebase -i origin/main                  # gộp "wip", "fix typo"
git push -u origin feature/BK-123-coupon   # lần đầu
git push --force-with-lease --force-if-includes   # các lần sau khi rebase
git revert 9f8e7d                          # hoàn tác trên main: thêm commit ngược
git reflog                                 # lỡ tay: tìm hash, tạo branch tại đó
```

`git rebase origin/main` gỡ các commit của bạn ra rồi đặt lại phía sau commit mới nhất của `main`. Nếu làm mỗi sáng, nhánh của bạn chỉ chậm hơn `main` vài commit, và conflict nếu có cũng nhỏ. Viết `origin/main` cho đủ, vì `main` trên máy bạn vẫn dừng ở lần kéo về trước. Lúc mình thử, trên server đã có commit mới mà `git rebase main` vẫn trả lời "is up to date".

Xong việc thì mở pull request (PR), tức là xin gộp nhánh vào `main` để người khác đọc trước. GitLab gọi là merge request.

## Giải quyết merge conflict và chạy lại test

Conflict xảy ra khi hai bên cùng sửa một chỗ. Git chèn cả hai bản vào file, ngăn bằng dấu `=======`, và chờ bạn quyết. Nó không hiểu code, nên bạn xoá bừa một bên thì nó vẫn coi như đã giải quyết. Khuyến mãi ở đầu bài bị mất vì vậy: một bên thêm giảm giá, bên kia sửa chỗ khác trên cùng dòng, và người gộp chỉ giữ một bên.

Đặt `git config --global merge.conflictStyle zdiff3` thì trong file hiện thêm bản gốc trước khi hai bên sửa. Nhìn bản gốc mới thấy mỗi bên định thêm cái gì. Sửa xong chạy toàn bộ test, đừng chỉ chạy test của file vừa gộp. Nhờ AI gộp giúp cũng được, nhưng yêu cầu nó nêu mỗi bên đã đổi gì so với bản gốc trước khi cho sửa, rồi bạn đối chiếu lại.

## Rebase nhánh riêng, merge vào nhánh chung

Merge giữ nguyên commit của hai bên và thêm một commit nối chúng lại. `main` chưa có gì mới thì Git chỉ dời con trỏ tới trước, gọi là fast-forward. Rebase thì chép commit của bạn thành commit mới, có hash (mã của commit) mới, đổi lại lịch sử là một đường thẳng dễ đọc.

```mermaid
flowchart TD
  Q{"Commit đã có người<br/>khác dựa vào?"} -->|"chưa"| P["Rebase, reset, amend:<br/>thoải mái"]
  Q -->|"rồi"| S["Merge, revert:<br/>thêm commit, không viết lại"]
  P --> F["Đẩy lại bằng<br/>--force-with-lease"]
```

Trên nhánh chỉ có mình làm, mình rebase. Đưa vào `main` thì bấm "Squash and merge" trên PR nếu trong đó toàn commit nhỏ lặt vặt, khi đó cả PR thành một commit. PR nào có từng commit rõ ràng, chạy được riêng, thì giữ nguyên, sau này `git bisect` dò ra đúng commit gây lỗi.

Sau khi rebase, `git push` sẽ bị từ chối vì server còn giữ các commit cũ. Lúc này mới cần ghi đè, và dùng `--force-with-lease` thay cho `--force`. Nếu có người vừa đẩy thêm lên nhánh đó, nó dừng lại và báo `stale info`. IDE hay tự chạy `git fetch` ngầm khiến nó tưởng bạn đã xem commit mới, thêm `--force-if-includes` thì vẫn chặn được.

## Lấy lại commit đã mất bằng git reflog

`git reset --hard` kéo nhánh về một commit cũ và ghi đè luôn file trên máy. Trên nhánh riêng thì được, miễn là đã commit hết những gì cần giữ. Trên nhánh release, việc đúng là `git revert`. Nó thêm một commit làm ngược lại commit sai, không ai bị mất gì.

Nếu đã lỡ reset thì mở `git reflog`. Git ghi lại mọi chỗ nhánh của bạn từng đứng, kể cả commit không còn nằm trên nhánh nào. Tìm hash trước lúc reset rồi `git branch rescue <hash>` là lấy lại được các commit đó. Nhật ký này chỉ nằm trên máy bạn, giữ những commit như vậy 30 ngày, và không cứu được thứ chưa từng commit.

Để không xảy ra nữa, bật branch protection cho `main` và nhánh release: cấm force push, bắt buộc qua PR và CI (máy tự build và chạy test) xanh. Đừng cho AI agent quyền push thẳng lên các nhánh đó.

## Chọn GitHub Flow, trunk-based hay Git Flow

Web deploy thường xuyên thì mình chọn cách đơn giản nhất: nhánh chỉ để một hai ngày, mở PR, CI xanh thì gộp vào `main`. Cách này tên là GitHub Flow. Trunk-based thì gộp nhiều lần mỗi ngày, tính năng làm dở được giấu sau một công tắc trong code (feature flag). Cách đó cần bộ test đáng tin.

Git Flow có thêm nhánh `develop` và `release/*`, nên nhiều bước hơn hẳn. Nó hợp khi bạn phải duy trì vài phiên bản cùng lúc, như app điện thoại hay phần mềm cài ở máy khách.

## Bài tập

### Bài 1: Tìm lỗi sau khi AI agent giải quyết conflict

`main` vừa thêm thuế, `feature/coupon` thêm giảm giá. Agent báo: "Đã resolve, giữ cả hai thay đổi, build xanh." Tìm lỗi, nghĩ một test làm lộ nó, và sửa.

```java
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).multiply(VAT_RATE);
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
// Bản agent chọn:
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
```

::::deep[Lời giải Bài 1]
Agent lấy nguyên bên `feature/coupon`, thuế biến mất. Build xanh chỉ nói rằng code biên dịch được.

Test: 2 đêm, mỗi đêm 1.000.000, giảm 100.000, `VAT_RATE = 1.08`. Bản của agent trả 1.900.000, đúng bằng giá chưa có thuế.

Khi sửa thì phải có cả hai, nhưng trừ giảm giá trước hay tính thuế trước là chuyện của người phụ trách giá, hỏi họ đã. Ví dụ họ chọn `(giá × số đêm − giảm giá) × VAT_RATE` thì kết quả là 2.052.000. Ghi lý do vào lời commit.
::::

### Bài 2: Khôi phục commit bị mất vì git push --force

Đồng nghiệp báo 2 commit của họ trên `release/2.4` không còn. Log cho thấy agent chạy `git push --force origin release/2.4` lúc 14:05. Trên máy của agent:

```text
$ git reflog show release/2.4
a11f0c2 release/2.4@{0}: reset: moving to HEAD~3
7be92d4 release/2.4@{1}: commit: fix(payment): retry IPN on 502
5c01e9a release/2.4@{2}: pull: Fast-forward
```

Chuyện gì đã xảy ra, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Agent lùi nhánh về 3 commit rồi ghi đè lên server. Ba commit đó gồm một commit của chính nó (`7be92d4`) và hai commit của đồng nghiệp vừa kéo về trước đó.

Báo cả team ngừng push lên `release/2.4`. Trên máy của agent chạy `git branch rescue 7be92d4`, xem `git log a11f0c2..rescue` có đủ ba commit không, rồi nhờ người có quyền đẩy lại. Thiếu commit nào thì lấy từ máy đồng nghiệp hoặc từ PR.

Về lâu dài, cấm force push lên `main` và `release/*`, không cho agent push nhánh chung, và trên nhánh chung chỉ dùng `git revert`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| merge conflict | /mɜːrdʒ ˈkɑːnflɪkt/ | xung đột khi gộp | "We hit a merge conflict because both teams edited the pricing logic." |
| rebase | /ˌriːˈbeɪs/ | đặt lại gốc nhánh | "I rebase my feature branch onto main before opening a pull request." |
| fast-forward | /ˌfæst ˈfɔːrwərd/ | tua thẳng con trỏ | "Since main hadn't moved, the merge was a fast-forward." |
| squash | /skwɑːʃ/ | gộp commit | "We squash each pull request into a single commit on main." |
| cherry-pick | /ˈtʃeri pɪk/ | chép một commit sang nhánh khác | "We cherry-picked the hotfix onto the release branch." |
| revert | /rɪˈvɜːrt/ | hoàn tác bằng commit ngược | "On a shared branch, revert is safer than reset." |
| reflog | /ˈriːflɑːɡ/ | nhật ký di chuyển của ref | "The reflog saved me after an accidental hard reset." |
| trunk-based development | /trʌŋk beɪst dɪˈveləpmənt/ | phát triển trên nhánh chính | "With trunk-based development, unfinished features hide behind flags." |
| feature flag | /ˈfiːtʃər flæɡ/ | cờ bật/tắt tính năng | "We merged the code behind a feature flag and enabled it gradually." |
| regression | /rɪˈɡreʃn/ | lỗi hồi quy | "I used git bisect to find the commit that introduced the regression." |
