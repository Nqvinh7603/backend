---
title: "Git: version control, staging area, object model và commit convention"
description: "Version control là gì, ba vùng của Git, object model (blob, tree, commit), Conventional Commits, commit hygiene và cách hoàn tác trong ngày bằng restore, amend."
date: 2026-11-17
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [staging-area, object-model, conventional-commits, commit-hygiene, git-amend]
---

> Cụm bài **Git**: **1. Commit và object model** · [2. Remote, tag và backup](/posts/git-remote-tag-va-backup) · [3. Branching, merge, rebase và PR](/posts/git-branching-merge-rebase)

Hãy tưởng tượng bạn muốn giữ lại "ảnh chụp" code của ứng dụng ở từng thời điểm. Cách ngây thơ nhất là copy cả thư mục dự án thành `project-v1`, `project-v2`, `project-final`, `project-final-that-su`... Rất nhanh bạn sẽ gặp hai vấn đề: **tốn dung lượng** (mỗi bản là một bản sao đầy đủ) và **không quản lý nổi** (bản nào sửa gì, ai sửa, so sánh hai bản thế nào, quay lại ra sao). Khi có thêm người thứ hai cùng sửa code thì cách này sụp đổ hoàn toàn.

Đó là bài toán mà **version control** giải quyết, và Git là công cụ gần như mặc định cho việc đó.

Phần 1 này đi qua nền tảng trên máy của bạn: Git là gì, ba vùng working directory, staging và repository, Git lưu dữ liệu bên trong ra sao, cách viết commit tử tế và cách hoàn tác trong ngày. Remote, clone, thói quen push hằng ngày và tag phiên bản nằm ở [phần 2](/posts/git-remote-tag-va-backup). Làm việc nhóm với branch, merge, rebase, conflict, reflog và Pull Request nằm ở [phần 3](/posts/git-branching-merge-rebase).

## 1. Version control và Git

**Version control system (VCS)** là phần mềm theo dõi và quản lý thay đổi của một tập file theo thời gian. Những việc nó làm được:

- Lưu và đánh dấu các phiên bản (version, tag).
- Xem lại code ở một phiên bản cũ.
- So sánh (diff) thay đổi giữa hai phiên bản.
- Hoàn tác thay đổi.
- Biết ai sửa dòng nào, khi nào, vì sao (`git blame`, commit message).

Có hai trường phái:

:::tradeoff[VCS tập trung vs phân tán]{level=junior}
| | Tập trung (centralized) | Phân tán (distributed) |
| --- | --- | --- |
| Ví dụ | Subversion (SVN), CVS, Perforce | Git, Mercurial |
| Lịch sử nằm ở đâu | Chỉ trên server | Mỗi máy có bản đầy đủ |
| Làm việc offline | Gần như không | Commit, branch, log, diff đều offline |
| Branch | Tốn kém, ít dùng | Rẻ (chỉ là một con trỏ), dùng liên tục |
:::

**Git** là VCS phân tán phổ biến nhất. Ba giá trị chính: theo dõi thay đổi, quản lý phiên bản, và làm cho việc nhiều developer cùng sửa một codebase trở nên đơn giản.

### Repository

**Repository (repo)** là nơi chứa code cùng toàn bộ lịch sử thay đổi của nó. Thông thường một repo ứng với một ứng dụng hoặc một dự án (ngoại lệ là mô hình *monorepo* chứa nhiều service trong một repo — Google, Meta dùng cách này).

```bash
mkdir booking-service && cd booking-service
git init            # tạo thư mục .git — đây chính là "repo"
git init -b main    # đặt tên nhánh mặc định là main (Git >= 2.28)
```

Mọi thứ Git biết nằm trong thư mục `.git`. Xoá `.git` là mất toàn bộ lịch sử, code hiện tại thì vẫn còn.

## 2. Quy trình commit: ba vùng của Git

"Save" trong editor chỉ ghi một file xuống đĩa. **Commit** thì khác: nó là một tập thay đổi trên nhiều file, được đóng gói thành một mốc lịch sử có tên tác giả, thời gian và lời giải thích.

Vấn đề: đến lúc commit thì đã sửa cả chục file, khó nhớ file nào thuộc thay đổi nào. Git giải quyết bằng một vùng trung gian gọi là **staging area** (còn gọi là *index*): trong lúc code, bạn đưa dần từng thay đổi đã xong vào đó, rồi commit đúng những gì đang nằm trong staging.

```mermaid
flowchart LR
  WD[Working directory<br/>file trên máy] -- git add --> SA[Staging area<br/>index]
  SA -- git commit --> REPO[(Repository<br/>chuỗi commit)]
  REPO -- git restore / git switch --> WD
  SA -->|"git restore --staged"| WD
```

- **Working directory**: file và thư mục bạn đang thấy và sửa.
- **Staging area**: bản nháp của commit tiếp theo.
- **Repository**: chuỗi các commit. Mỗi lần `git commit`, một commit mới được thêm vào.

```bash
git status                 # file nào đã sửa, file nào đã stage, file nào chưa được theo dõi
git add src/Hotel.java     # stage một file
git add .                  # stage mọi thay đổi trong thư mục hiện tại
git add -p                 # stage từng đoạn (hunk) — senior hay dùng để tách commit sạch
git diff                   # working directory so với staging
git diff --staged          # staging so với commit gần nhất (cái sắp được commit)
git commit -m "feat(hotel): add search by city"
git log --oneline --graph --decorate
```

Mỗi commit có một **mã hash** (SHA-1 40 ký tự, ví dụ `a1b2c3d...`; Git đang dần hỗ trợ SHA-256). Hash này được tính từ nội dung commit, nên chỉ cần đổi một byte là ra hash khác.

:::pitfall[`git add .` dễ stage nhầm file rác]{level=junior}
`git add .` tiện nhưng dễ lỡ stage file rác (log, `.env`, file build). Luôn có `.gitignore` từ commit đầu tiên và đọc lại `git status` trước khi commit.
:::

## 3. Bên trong Git: object model

Phần này slide không nói, nhưng là thứ giúp bạn hiểu *vì sao* Git hành xử như vậy — và là câu hỏi phỏng vấn senior kinh điển.

Git về bản chất là một **kho key-value theo nội dung (content-addressable store)**: key là hash của nội dung, value là nội dung được nén. Có bốn loại object:

| Object | Chứa gì |
| --- | --- |
| **blob** | Nội dung một file (không có tên file) |
| **tree** | Danh sách `tên → blob/tree` kèm quyền — tức là một thư mục |
| **commit** | Trỏ tới một tree gốc + commit cha (0, 1 hoặc nhiều) + tác giả, committer, thời gian, message |
| **tag** (annotated) | Trỏ tới một object khác, có người tạo, message, có thể ký GPG |

```mermaid
flowchart TB
  C2[commit c2<br/>feat: add room] --> C1[commit c1<br/>init]
  C2 --> T2[tree /]
  T2 --> B1[blob README.md]
  T2 --> T3[tree src/]
  T3 --> B2[blob Hotel.java]
  T3 --> B3[blob Room.java]
  C1 --> T1[tree /]
  T1 --> B1
  MAIN([refs/heads/main]) --> C2
  HEAD([HEAD]) --> MAIN
```

Những hệ quả quan trọng:

- **Commit là snapshot, không phải diff.** Mỗi commit trỏ tới toàn bộ cây thư mục. Git không tốn gấp đôi dung lượng vì file không đổi thì dùng lại đúng blob cũ (cùng nội dung → cùng hash). Về sau Git còn nén các object vào *packfile* bằng delta.
- **Lịch sử là bất biến.** Hash của commit phụ thuộc vào hash của cha. Sửa một commit cũ (amend, rebase) thực chất là *tạo commit mới* với hash mới; commit cũ vẫn nằm đó cho đến khi bị dọn rác.
- **Branch chỉ là một file nhỏ chứa hash.** `refs/heads/main` là một file text 41 byte. Tạo branch gần như miễn phí.
- **HEAD** là con trỏ tới branch hiện tại (hoặc trỏ thẳng vào một commit — trạng thái *detached HEAD*).

Tự kiểm chứng:

```bash
echo "hello" | git hash-object --stdin   # ra hash của blob
git cat-file -t HEAD                     # commit
git cat-file -p HEAD                     # in ra tree, parent, author...
git cat-file -p HEAD^{tree}              # in ra nội dung thư mục gốc
cat .git/HEAD                            # ref: refs/heads/main
cat .git/refs/heads/main                 # một hash
```

## 4. Commit convention và commit hygiene

Slide giới thiệu chuẩn **Conventional Commits**:

```text
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

- **type**: loại thay đổi.
- **scope**: phạm vi / domain bị ảnh hưởng (`user`, `booking`, `payment`).
- **description**: tóm tắt ngắn gọn thay đổi.

| type | Khi nào dùng |
| --- | --- |
| `feat` | Thêm tính năng mới cho người dùng |
| `fix` | Sửa bug |
| `refactor` | Đổi cấu trúc code mà **không đổi hành vi** |
| `perf` | Tối ưu hiệu năng |
| `style` | Format, khoảng trắng, dấu chấm phẩy — không đổi logic |
| `test` | Thêm/sửa test |
| `docs` | Tài liệu |
| `build` / `ci` | Build tool, dependency, pipeline |
| `chore` | Việc vặt khác (dọn dẹp, cấu hình) |

Ví dụ của mình:

```text
feat(booking): reject bookings with checkout before checkin
fix(hotel): return 404 instead of 500 when hotel id is unknown
refactor(search): extract price calculation into PricingService
feat(api)!: rename /hotels/search to /hotels

BREAKING CHANGE: clients must call GET /api/v1/hotels with query params.
```

:::pitfall[Sửa format là `style`, không phải `refactor`]{level=junior}
Đính chính nhỏ so với slide: theo đặc tả Conventional Commits, sửa *format* code thì dùng `style`, còn `refactor` là thay đổi cấu trúc không đổi hành vi. Ngoài ra còn `perf`, `test`, `build`, `ci`. Dấu `!` hoặc footer `BREAKING CHANGE:` đánh dấu thay đổi phá vỡ tương thích — các tool như semantic-release dựa vào đó để tăng major version.
:::

**Commit hygiene** — những gì senior để ý khi đọc lịch sử của người khác:

1. **Một commit, một ý.** Không trộn "sửa bug" với "đổi tên biến khắp nơi". Dùng `git add -p` để tách.
2. **Mỗi commit đều build và pass test.** Nhờ vậy `git bisect` mới dùng được.
3. **Subject ở thể mệnh lệnh, ≤ ~72 ký tự**: "add", không phải "added"/"adding".
4. **Body giải thích *vì sao***, không lặp lại *cái gì* (diff đã cho thấy cái gì).
5. **Không commit secret.** Nếu lỡ push, coi như secret đã lộ: rotate ngay, rồi mới tính đến việc xoá khỏi lịch sử (`git filter-repo`).
6. Dọn commit "wip", "fix typo" **trước khi** mở PR (interactive rebase / squash), không phải sau khi đã merge.

## 5. Hoàn tác trong ngày: restore và amend

Những lệnh hoàn tác dùng hằng ngày, khi chưa push:

```bash
git restore src/Hotel.java            # bỏ thay đổi chưa stage của file (mất hẳn, cẩn thận)
git restore --staged src/Hotel.java   # bỏ file khỏi staging, thay đổi vẫn còn trong working directory
git commit --amend                    # sửa commit cuối: thêm file quên add, sửa message
git commit --amend --no-edit          # gộp thay đổi đang stage vào commit cuối, giữ nguyên message
```

`--amend` tạo một commit **mới** thay cho commit cuối (hash đổi, đúng như object model ở mục 3), nên chỉ dùng khi commit đó chưa push. Đã push rồi thì thêm một commit sửa.

## Bài tập

### Bài 1 (tự đặt) — Tự kiểm chứng object model

**Đề:** Chứng minh bằng lệnh rằng (a) commit là snapshot nhưng file không đổi không bị lưu lần thứ hai, (b) branch chỉ là một file chứa hash.

**Lời giải:**

```bash
git init -b main objects-lab && cd objects-lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt
git commit -qam "second"

git rev-parse HEAD:a.txt HEAD~1:a.txt     # hai hash GIỐNG nhau: a.txt không đổi, dùng lại đúng một blob
git rev-parse HEAD:b.txt HEAD~1:b.txt     # hai hash KHÁC nhau: b.txt đổi nội dung nên có blob mới
git cat-file -p HEAD                      # tree + parent + author: commit trỏ tới cả cây, không phải diff
cat .git/refs/heads/main                  # đúng bằng hash in ra ở dòng dưới
git rev-parse HEAD
git count-objects -v                      # count: 7
```

Kết quả: hai commit chỉ tạo ra 7 object, gồm 3 blob (`hello`, `world`, `world v2`), 2 tree và 2 commit. `a.txt` xuất hiện trong cả hai snapshot nhưng chỉ có một blob, vì cùng nội dung thì cùng hash. Đó là lý do "commit là snapshot" không làm repo phình gấp đôi.

## Câu hỏi phỏng vấn

### Junior

:::interview[`git commit --amend` làm gì, và khi nào không nên dùng?]{level=junior}
Nó thay commit cuối bằng một commit **mới** gồm thay đổi đang stage và message (có thể sửa). Vì hash commit phụ thuộc vào nội dung, amend luôn đổi hash. Không nên amend commit đã push lên nhánh người khác đang dùng: lịch sử của bạn và của remote tách ra, phải force push và người khác bị lệch. Đã push rồi thì thêm một commit sửa.
:::

:::interview[Git và GitHub khác nhau thế nào?]{level=junior}
Git là công cụ version control phân tán chạy trên máy bạn. GitHub là dịch vụ lưu trữ Git repo trên mạng, kèm thêm Pull Request, issue, CI (Actions), phân quyền. Bạn có thể dùng Git mà không cần GitHub (GitLab, Bitbucket, hoặc server tự dựng).
:::

:::interview[Staging area dùng để làm gì?]{level=junior}
Là bản nháp của commit tiếp theo. Nó cho phép chọn chính xác thay đổi nào vào commit (kể cả từng đoạn trong một file với `git add -p`), nhờ vậy một lần sửa nhiều thứ vẫn tách được thành các commit có ý nghĩa riêng.
:::

### Mid

:::interview[Commit lưu snapshot hay diff? Vậy sao repo không phình gấp nhiều lần?]{level=mid}
Snapshot: mỗi commit trỏ tới một tree gốc mô tả toàn bộ thư mục. Nhưng Git là kho lưu theo nội dung, file không đổi có cùng hash nên commit mới dùng lại đúng blob cũ, chỉ file thay đổi mới sinh blob mới. Về sau `git gc` gom object vào packfile và nén delta giữa các phiên bản giống nhau. Diff không được lưu mà được tính ra khi bạn chạy `git diff` hay `git log -p`.
:::

:::interview[Conventional Commits mang lại lợi ích gì ngoài lịch sử dễ đọc?]{level=mid}
Message có cấu trúc nên máy đọc được: semantic-release hay release-please tự tính version tiếp theo (`fix` tăng patch, `feat` tăng minor, `!` hoặc `BREAKING CHANGE` tăng major) và sinh changelog; lọc lịch sử theo type hoặc scope dễ dàng. Có thể ép quy ước bằng commitlint trong hook hoặc CI. Kết hợp với "một commit một ý" thì revert và bisect cũng chính xác hơn.
:::

### Senior

:::interview[Giải thích object model của Git. Branch thực chất là gì?]{level=senior}
Git là kho lưu trữ theo nội dung với bốn loại object: blob (nội dung file), tree (thư mục: tên → blob/tree), commit (trỏ tới tree gốc, các commit cha, metadata) và annotated tag. Mỗi object được định danh bằng hash nội dung. Commit là snapshot toàn bộ cây, file không đổi dùng lại blob cũ. Branch chỉ là một ref — file chứa hash của commit đầu nhánh; HEAD trỏ tới branch hiện tại. Vì hash commit phụ thuộc vào cha, sửa lịch sử luôn tạo ra commit mới.
:::

:::interview[Một secret (API key) đã bị push lên main. Bạn làm gì?]{level=senior}
Coi như đã lộ: rotate/thu hồi key ngay lập tức — đó là bước quan trọng nhất, vì bản clone, fork, cache CI có thể đã có key. Sau đó xoá khỏi code, đưa vào secret manager/biến môi trường. Nếu cần xoá khỏi lịch sử thì dùng `git filter-repo` hoặc BFG, force push có phối hợp với cả team, và yêu cầu nhà cung cấp (GitHub) xoá cache. Thêm phòng ngừa: secret scanning, pre-commit hook (gitleaks), `.gitignore` cho file `.env`.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| version control | /ˈvɜːʒn kənˈtroʊl/ | quản lý phiên bản | "Version control lets us see who changed what and roll back safely." |
| repository | /rɪˈpɑːzətɔːri/ | kho chứa code và lịch sử | "Each service lives in its own repository." |
| staging area | /ˈsteɪdʒɪŋ ˈeriə/ | vùng chuẩn bị commit | "I use the staging area to split my work into focused commits." |
| commit | /kəˈmɪt/ | ghi một mốc thay đổi | "Every commit on main should build and pass the tests." |
| snapshot | /ˈsnæpʃɑːt/ | ảnh chụp trạng thái | "A commit is a snapshot of the whole tree, not a diff." |
| hash | /hæʃ/ | mã băm định danh object | "Every object is identified by the hash of its content." |
| content-addressable | /ˈkɑːn.tent əˈdres.ə.bəl/ | định địa chỉ theo nội dung | "Git is a content-addressable store, so identical files share one blob." |
| amend | /əˈmend/ | sửa commit cuối | "I only amend commits that I haven't pushed yet." |
| imperative mood | /ɪmˈper.ə.tɪv muːd/ | thể mệnh lệnh | "I write commit subjects in the imperative mood, like 'add retry to the payment client'." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.*
