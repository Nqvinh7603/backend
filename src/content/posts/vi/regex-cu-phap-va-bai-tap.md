---
title: "Regex: cú pháp, Java API và các bài tập validate cơ bản"
description: "Regex cho backend Java: cú pháp cốt lõi (lớp ký tự, quantifier, anchor, group, lookaround, flag) kèm những chỗ slide hay viết sai, Pattern/Matcher, các bẫy của String.replaceAll/split, vì sao \"engine regex của Java không tốt\" là nhận định sai, và ba bài tập validate: tên file ảnh, số, email."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-advanced
tags: [regex, pattern-matcher, lookaround, named-groups, input-validation]
---

> Cụm bài **Regex**: **1. Cú pháp, Java API và bài tập validate** · [2. Bài tập: cấu hình mạng, log sang CSV, lookbehind, dòng trùng](/posts/regex-bai-tap-log-lookbehind-dong-trung) · [3. Engine, backtracking và catastrophic backtracking](/posts/regex-engine-backtracking-va-redos) · [4. ReDoS trong Java: sự cố và phòng thủ](/posts/redos-trong-java-su-co-va-phong-thu)

Backend đụng tới regex nhiều hơn mình nghĩ: validate input ở `@Pattern`, tách field trong log, đổi định dạng dữ liệu một lần trong VS Code, viết rule cho Nginx hay alert, lọc file bằng `grep`. Viết regex chạy đúng với ví dụ trước mặt thì dễ; viết regex **không khớp nhầm**, và đọc lại được sau ba tháng, thì cần hiểu cú pháp cho chắc.

Bài này đi qua cú pháp cốt lõi, cách dùng regex trong Java (`Pattern`, `Matcher` và mấy method của `String` hay gây bug), rồi giải ba bài validate. Các bài tập lớn hơn (cấu hình mạng, log sang CSV, lookbehind, dòng trùng) ở [bài 2](/posts/regex-bai-tap-log-lookbehind-dong-trung); engine chạy thế nào ở [bài 3](/posts/regex-engine-backtracking-va-redos), và vì sao một regex có thể làm treo service cùng cách phòng ở [bài 4](/posts/redos-trong-java-su-co-va-phong-thu). Mọi pattern đã chạy thử trên JDK 21. Kiến thức về `String` có ở [bài mảng và chuỗi](/posts/mang-va-chuoi-java).

## 1. Regex là gì, và vì sao mỗi ngôn ngữ một kiểu

Regular expression (regex) là một ngôn ngữ nhỏ để mô tả **mẫu** của chuỗi. Đầu vào là một chuỗi và một pattern, đầu ra là các đoạn khớp (match), kèm các nhóm con bên trong mỗi match. Bốn việc hay dùng nhất:

- **Validate**: chuỗi này có đúng dạng mã đơn hàng, số điện thoại, email không.
- **Tìm kiếm**: dòng log nào có `ERROR` và mã lỗi `PAY-\d+`.
- **Parse**: tách timestamp, user id, voucher id ra khỏi một dòng log.
- **Biến đổi**: đổi `2023-09-12` thành `12/09/2023` trên cả file.

Cú pháp regex giống một **interface**, còn **engine** của mỗi ngôn ngữ là một **implementation**. Java (`java.util.regex`), JavaScript, PCRE (PHP, Nginx), Python `re`, POSIX (`grep`, `sed`), RE2 (Go) giống nhau ở phần lõi nhưng khác nhau ở chi tiết: có hỗ trợ lookbehind không, `\w` có gồm chữ có dấu không, `$` khớp trước `\n` cuối chuỗi hay không, có possessive quantifier không. Người ta gọi mỗi biến thể là một **flavor**. Khi thử regex trên regex101, chọn đúng flavor của nơi regex sẽ chạy.

## 2. Cú pháp cốt lõi

### 2.1. Ký tự, escape và lớp ký tự

Ký tự thường khớp chính nó: `car` khớp chữ "car". Các **metacharacter** `. ^ $ * + ? ( ) [ ] { } | \` có nghĩa đặc biệt; muốn khớp chúng theo nghĩa đen thì escape bằng `\`, ví dụ `\.` khớp dấu chấm.

**Lớp ký tự** `[...]` khớp **một** ký tự thuộc tập:

| Cú pháp | Ý nghĩa | Ví dụ khớp |
|---|---|---|
| `[abc]` | một trong a, b, c (tương đương `a\|b\|c` nhưng gọn và nhanh hơn) | `b` |
| `[a-z]`, `[0-9]`, `[a-zA-Z0-9]` | một ký tự trong khoảng | `q`, `7` |
| `[^abc]` | một ký tự **không** thuộc tập (phủ định) | `x`, `1` |
| `[a-z.]` | trong lớp ký tự, `.` là dấu chấm thật, không cần escape | `.` |

Slide gọi `[abc]` là "optional item"; tên đúng là **character class**. Phân biệt `^` ở hai chỗ: đầu pattern là anchor, đầu lớp ký tự là phủ định.

### 2.2. Shorthand class và dấu chấm

| Shorthand | Mặc định trong Java | Phủ định |
|---|---|---|
| `\d` | `[0-9]` | `\D` |
| `\w` | `[a-zA-Z_0-9]` | `\W` |
| `\s` | `[ \t\n\x0B\f\r]` | `\S` |
| `\h` | khoảng trắng ngang (space, tab, ...) | `\H` |
| `\R` | một xuống dòng bất kỳ: `\n`, `\r\n`, `\r`, ... | |
| `.` | mọi ký tự **trừ ký tự xuống dòng** | |

:::pitfall[Dấu chấm không khớp ký tự xuống dòng]{level=junior}
Nhiều tài liệu (kể cả slide khoá học) ghi `.` là "mọi ký tự". Thực ra mặc định `.` khớp mọi ký tự **trừ** line terminator (`\n`, `\r`, ...). Vì vậy `a.b` không khớp `"a\nb"`. Muốn `.` khớp cả xuống dòng thì bật cờ `DOTALL` (inline `(?s)`), hoặc dùng `[\s\S]` để chắc chắn trong mọi flavor. Đây là nguyên nhân hay gặp khi regex parse log nhiều dòng (stack trace) chạy đúng với dòng đầu rồi dừng.
:::

:::til[`\w` và `\d` trong Java mặc định chỉ là ASCII]{level=mid}
Trong Java, `\w` không khớp `é` và `\d` không khớp chữ số Ả Rập `٣`. Bật `Pattern.UNICODE_CHARACTER_CLASS` (inline `(?U)`) thì cả hai khớp theo Unicode, đổi lại chậm hơn một chút. Với dữ liệu tiếng Việt, `\w+` sẽ cắt "Nguyễn" thành "Nguy" và "n". Muốn khớp chữ cái có dấu mà không bật cờ, dùng `\p{L}` (mọi chữ cái Unicode) và `\p{M}` (dấu kết hợp, khi chuỗi chưa chuẩn hoá NFC).
:::

### 2.3. Quantifier

| Quantifier | Ý nghĩa |
|---|---|
| `*` | 0 lần trở lên |
| `+` | 1 lần trở lên |
| `?` | 0 hoặc 1 lần |
| `{n}` | đúng n lần |
| `{n,}` | ít nhất n lần |
| `{n,m}` | từ n đến m lần |

Quantifier áp lên phần tử **ngay trước** nó: `ab+` là a rồi nhiều b, `(ab)+` là nhiều cặp ab. Mặc định quantifier là **greedy** (ăn nhiều nhất có thể rồi nhả dần); thêm `?` thành **lazy** (`*?`, `+?`), thêm `+` thành **possessive** (`*+`, `++`). Ba kiểu này khác nhau thế nào ở bên trong engine là nội dung chính của [bài 3](/posts/regex-engine-backtracking-va-redos).

:::pitfall[`{n, m}` có dấu cách không phải là quantifier]{level=junior}
Slide khoá học viết `{n, m}`, có dấu cách sau dấu phẩy. Trong Java, `Pattern.compile("a{1, 3}")` ném `PatternSyntaxException: Unclosed counted closure`. Trong JavaScript, `/a{1, 3}/` không báo lỗi mà coi cả cụm là chữ thường, tức chỉ khớp đúng chuỗi `a{1, 3}`, một bug âm thầm. Viết liền `{1,3}`.
:::

### 2.4. Anchor và word boundary

Anchor khớp một **vị trí**, không ăn ký tự nào:

- `^`: đầu chuỗi (hoặc đầu dòng khi bật `MULTILINE`).
- `$`: cuối chuỗi (hoặc cuối dòng khi bật `MULTILINE`). Trong Java, không bật cờ, `$` còn khớp ngay trước một `\n` cuối chuỗi; muốn "đúng cuối chuỗi" dùng `\z`.
- `\b`: ranh giới từ, chỗ một bên là `\w` và bên kia không phải. `\bcar\b` khớp "car" trong "my car" nhưng không khớp trong "carpet".

Thiếu anchor là lỗi validate phổ biến nhất: `\d{6}` dùng với `find()` sẽ "khớp" cả `"abc1234567xyz"`.

### 2.5. Group, alternation và backreference

- `(...)`: **capturing group**, gom một cụm để áp quantifier hoặc alternation, và nhớ đoạn khớp để lấy ra sau (`group(1)`).
- `(?<name>...)`: **named group**, lấy bằng `group("name")`. Dễ đọc hơn nhiều khi pattern có từ ba nhóm trở lên.
- `(?:...)`: **non-capturing group**, chỉ gom, không nhớ.
- `|`: **alternation**, khớp một trong các nhánh. Độ ưu tiên của `|` thấp nhất: `^cat|dog$` là `(^cat)|(dog$)`, không phải `^(cat|dog)$`.
- `\1`, `\k<name>`: **backreference**, khớp lại **đúng đoạn text** mà nhóm đã bắt. `\b(\w+) \1\b` tìm từ lặp như "is is".

### 2.6. Lookaround

Lookaround kiểm tra điều kiện ở một vị trí mà **không ăn ký tự** nào, nên phần nó kiểm tra không nằm trong match:

| Cú pháp | Tên | Nghĩa |
|---|---|---|
| `X(?=Y)` | positive lookahead | X, nếu ngay sau là Y |
| `X(?!Y)` | negative lookahead | X, nếu ngay sau không phải Y |
| `(?<=Y)X` | positive lookbehind | X, nếu ngay trước là Y |
| `(?<!Y)X` | negative lookbehind | X, nếu ngay trước không phải Y |

Ví dụ: `\d+(?= VND)` trên "Bob added 2000 VND" khớp `2000` mà không kèm " VND"; trên "$2000 fly" thì không khớp gì.

Slide nhắc thêm kiểu **IF điều kiện THEN biểu thức**: đó là conditional `(?(1)then|else)`, chỉ có ở PCRE, .NET, Python. Java ném `PatternSyntaxException: Unknown inline modifier`, JavaScript cũng không có. Trong Java, thay bằng alternation hoặc tách thành hai pattern.

:::pitfall[Lookbehind trong Java phải có độ dài tối đa rõ ràng, và có lúc sai mà không báo lỗi]{level=senior}
Java chỉ cho lookbehind có độ dài tối đa xác định được. `(?<=(ab)+)c` bị từ chối ngay khi compile ("Look-behind group does not have an obvious maximum length"). Nguy hiểm hơn: trên JDK 21 mình thử, `(?<=passport\s*:\s*)\d+` (hai quantifier `*` trong lookbehind) **compile thành công nhưng không bao giờ khớp**, kể cả với `"passport:123"`; trong khi `(?<=a\s*)b` (một `*`) lại chạy đúng. Không nên dựa vào hành vi này. Luôn giới hạn độ dài: `(?<=passport\s{0,5}:\s{0,5})\d+` khớp đúng `123`. Hoặc dùng capturing group thay cho lookbehind, cách này chạy được ở mọi flavor.
:::

### 2.7. Flag

| Flag (JS) | Java | Inline | Tác dụng |
|---|---|---|---|
| `i` | `CASE_INSENSITIVE` | `(?i)` | không phân biệt hoa thường |
| `m` | `MULTILINE` | `(?m)` | `^`, `$` khớp ở đầu và cuối **mỗi dòng** |
| `s` | `DOTALL` | `(?s)` | `.` khớp cả xuống dòng |
| `g` | (không có) | | trả về mọi match thay vì dừng ở match đầu |
| | `UNICODE_CHARACTER_CLASS` | `(?U)` | `\w`, `\d`, `\b` theo Unicode |
| | `COMMENTS` | `(?x)` | bỏ qua khoảng trắng và cho phép `#` comment trong pattern |

:::pitfall[Java không có cờ `g`, còn `m` không làm dấu chấm khớp xuống dòng]{level=mid}
Cờ `g` (global) là khái niệm của JavaScript và regex101. Trong Java, "lấy mọi match" nghĩa là gọi `matcher.find()` trong vòng lặp hoặc dùng `matcher.results()`; `replaceAll` vốn đã thay mọi chỗ. Hai cờ hay bị nhầm: `MULTILINE` chỉ đổi nghĩa của `^` và `$` (đầu và cuối từng dòng), còn `DOTALL` mới làm `.` khớp `\n`. Parse một block log nhiều dòng thường cần cả hai: `(?ms)`.
:::

## 3. Regex trong Java

### 3.1. `Pattern` và `Matcher`

`Pattern` là regex đã compile (bất biến, thread-safe, nên tạo một lần rồi dùng lại). `Matcher` là trạng thái của một lần so khớp trên một input (không thread-safe, tạo mới mỗi lần dùng).

```java
private static final Pattern ORDER_ID = Pattern.compile("ORD-(?<year>\\d{4})-(?<seq>\\d{6})");

Matcher m = ORDER_ID.matcher("refund ORD-2026-000123 approved");
if (m.find()) {
    String year = m.group("year");   // "2026"
    String seq  = m.group("seq");    // "000123"
    int start = m.start();           // vị trí bắt đầu của match
}
```

Ba cách so khớp khác nhau ở chỗ phải khớp bao nhiêu phần input:

| Method | Nghĩa | `\d+` trên `"abc123"` | `\d+` trên `"123abc"` |
|---|---|---|---|
| `matches()` | **toàn bộ** input phải khớp | false | false |
| `lookingAt()` | khớp từ **đầu** input, không cần hết | false | true |
| `find()` | tìm match **tiếp theo** ở bất kỳ đâu | true | true |

`matches()` tự neo hai đầu, nên khi validate bằng `matches()` không cần `^...$`; khi dùng `find()` thì bắt buộc phải có anchor.

Lấy mọi match thành stream (Java 9+):

```java
List<String> ids = ORDER_ID.matcher(text).results()
        .map(r -> r.group(2))   // MatchResult không có group(String) trước Java 20
        .toList();
```

### 3.2. Thay thế, quote và split

```java
"2023-09-12".replaceAll("(?<y>\\d{4})-(?<m>\\d{2})-(?<d>\\d{2})", "${d}/${m}/${y}"); // "12/09/2023"
```

Trong chuỗi thay thế, `$1` và `${name}` là tham chiếu nhóm, còn `\` là ký tự escape. Hai bẫy hay gặp:

:::pitfall[Chuỗi thay thế trong `replaceAll` không phải text thường]{level=mid}
`"price".replaceAll("price", "$5")` không cho ra "$5" mà ném `IndexOutOfBoundsException: No group 5`, vì `$5` được hiểu là nhóm thứ 5. Bug kiểu này nổ ở production khi chuỗi thay thế đến từ dữ liệu người dùng hoặc từ cấu hình (giá tiền, mật khẩu có `$` hay `\`). Khi phần thay thế là dữ liệu, bọc bằng `Matcher.quoteReplacement(value)`. Khi không cần regex, dùng `String.replace(CharSequence, CharSequence)`: nó thay **mọi** chỗ, theo nghĩa đen (cái tên dễ làm tưởng `replace` chỉ thay chỗ đầu).
:::

:::pitfall[`split(".")` trả về mảng rỗng]{level=junior}
Tham số của `String.split` là regex. `"a.b.c".split(".")` cho mảng **rỗng**: `.` khớp mọi ký tự, nên mọi phần tử đều rỗng, và `split` bỏ các chuỗi rỗng ở cuối. Viết `split("\\.")` hoặc `split(Pattern.quote("."))`. Tương tự với `|`, `$`, `+`: `"a|b".split("|")` tách từng ký tự. `Pattern.quote(s)` biến cả chuỗi thành literal, hữu ích khi delimiter đến từ cấu hình.
:::

:::tradeoff[`String.matches/replaceAll/split` hay `Pattern` dựng sẵn]{level=mid}
- `String.matches`, `replaceAll`, `replaceFirst` và `split` **compile lại pattern ở mỗi lần gọi**. Riêng `split` có đường tắt: delimiter là một ký tự không phải metacharacter (`","`), hoặc hai ký tự gồm `\` và một ký tự không phải chữ hay số (`"\\."`), thì không dùng regex engine.
- Đo thô trên máy mình (vòng lặp 1 triệu lần, không phải JMH): validate email bằng `String.matches` khoảng 500 ns/lần, bằng `static final Pattern` dựng sẵn khoảng 240 ns/lần. Phần chênh là chi phí compile và rác sinh ra.
- Chọn: code chạy một lần (script, migration, test) dùng method của `String` cho gọn. Code nằm trên đường xử lý request, trong vòng lặp hay consumer Kafka thì dùng `private static final Pattern`.
:::

### 3.3. Escape trong string literal

Trong Java, regex nằm trong string literal nên mỗi `\` của regex phải viết thành `\\`: regex `\d+\.\d+` thành `"\\d+\\.\\d+"`; muốn khớp một dấu `\` thật cần `"\\\\"`. Pattern dài nên:

- copy từ regex101 (flavor Java) và để IDE tự escape khi paste vào string (IntelliJ làm việc này);
- tách thành nhiều đoạn có tên hoặc dùng cờ `COMMENTS` để chú thích;
- đặt trong text block khi pattern nhiều dòng (text block **không** bỏ được việc escape `\`, chỉ đỡ phải nối chuỗi).

```java
private static final Pattern LOG_LINE = Pattern.compile("""
        ^(?<ts>\\S+)\\s+          # timestamp ISO-8601
        (?<level>INFO|WARN|ERROR)\\s+
        (?<pid>\\d+)\\s+
        (?<logger>\\w+):\\s
        (?<msg>.*)$
        """, Pattern.COMMENTS | Pattern.MULTILINE);
```

Với cờ `COMMENTS`, khoảng trắng trong pattern bị bỏ qua; khoảng trắng cần khớp thật phải viết là `\s` hoặc `\ `.

## 4. "Engine regex của Java không tốt"?

Slide khuyên chọn engine JavaScript trên regex101 vì "engine regex của Java chạy không tốt", và nếu regex101 báo lỗi thì thử trên code thật. Lời khuyên này cần sửa lại.

`java.util.regex` là một engine backtracking đầy đủ tính năng. Nó có những thứ mà JavaScript mãi đến gần đây mới có, hoặc vẫn chưa có: possessive quantifier, atomic group `(?>...)`, `\R`, `\h`, `\G`, `\z`, lớp Unicode `\p{...}`, giao và trừ lớp ký tự (`[a-z&&[^aeiou]]`). regex101 có flavor **Java 8**, dùng flavor đó khi regex sẽ chạy trong Java.

Khác biệt thật giữa Java và JavaScript, nguồn gốc của cảm giác "Java không chạy":

| Chủ đề | Java | JavaScript |
|---|---|---|
| Lấy mọi match | vòng lặp `find()`, `results()` | cờ `g`, `matchAll` |
| Validate | `matches()` tự neo cả chuỗi | phải tự viết `^...$` |
| Escape | `\\` trong string literal | `/\d/` viết thẳng |
| Lookbehind | độ dài tối đa phải xác định | cho độ dài tuỳ ý |
| `\w`, `\d` | ASCII, trừ khi bật `(?U)` | ASCII, cờ `u` không đổi `\w` |
| Possessive, atomic | có | không có possessive; atomic chưa phổ biến |
| Tham chiếu nhóm khi thay thế | `$1`, `${name}` | `$1`, `$<name>` |

Điểm yếu thật của Java (và của JavaScript, PCRE, Python) nằm ở chỗ khác: chúng đều là engine **backtracking**, nên một số pattern có thể chạy rất lâu trên input xấu, và Java không có cơ chế timeout sẵn. Đó là chủ đề của [bài 3](/posts/regex-engine-backtracking-va-redos) và [bài 4](/posts/redos-trong-java-su-co-va-phong-thu).

:::pitfall[Kiểm regex trên đúng flavor sẽ chạy nó]{level=mid}
Một regex đúng trên regex101 với flavor JavaScript có thể compile lỗi trong Java (lookbehind không giới hạn, `{n, m}` có dấu cách bị JS coi là literal) hoặc khớp khác đi (`$` trước `\n` cuối, `\w` với Unicode). Quy trình an toàn: thử trên regex101 với flavor của môi trường chạy (Java 8, PCRE2 cho Nginx, POSIX ERE cho `grep -E`), rồi viết unit test trong Java gồm cả case **phải khớp** lẫn case **không được khớp**.
:::

## Bài tập

Mọi lời giải dưới đây đã chạy trên JDK 21 (file `Exercises.java`, chạy bằng `java Exercises.java`); output ghi trong phần giải thích.

### Bài 1: Tìm tên file ảnh

Cho danh sách tên file, mỗi dòng một tên (`.git`, `students.json`, `flowers.jpg`, `deers.png`, `index.html`, `river.jpeg`, `db.sql`). Tìm những tên là file ảnh.

```java
static final Pattern IMAGE = Pattern.compile(
        "^[^/\\s]+\\.(?:jpe?g|png|gif|webp)$",
        Pattern.MULTILINE | Pattern.CASE_INSENSITIVE);

IMAGE.matcher(files).results().map(MatchResult::group).toList();
// [flowers.jpg, deers.png, river.jpeg]
```

- `MULTILINE` để `^` và `$` neo theo từng dòng; `CASE_INSENSITIVE` để nhận cả `PHOTO.JPG`.
- `[^/\s]+` thay cho `.+`: tên file không chứa `/` hay khoảng trắng. Lớp phủ định nói rõ cái gì không được phép, và không bao giờ vượt qua ranh giới dòng.
- `jpe?g` gộp `jpg` và `jpeg`. Phần đuôi đặt trong `(?:...)` vì chỉ cần gom, không cần lấy ra.
- Kiểm tra đuôi file **không** chứng minh được file là ảnh. Khi nhận upload, đọc magic bytes hoặc dùng thư viện như Apache Tika.

### Bài 2: Tìm số

Mỗi dòng một chuỗi: `1`, `123`, `1234.56`, `57890`, `1,234.78`, `1234A56`. Tìm các dòng là số hợp lệ, gồm số nguyên, số thập phân, và số có dấu phẩy ngăn cách hàng nghìn; loại `1234A56`.

```java
static final Pattern NUMBER = Pattern.compile(
        "^(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?$", Pattern.MULTILINE);
// [1, 123, 1234.56, 57890, 1,234.78]
```

Phần nguyên có hai nhánh: có dấu phẩy thì phải đúng nhóm ba chữ số (`1,234`, `12,345,678`, không chấp nhận `12,34`), không có dấu phẩy thì `\d+`. Phần thập phân `(?:\.\d+)?` là tuỳ chọn. Anchor hai đầu là thứ loại `1234A56`: bỏ anchor đi thì `find()` sẽ khớp `1234` bên trong nó.

Trong code thật, đừng dừng ở regex: parse bằng `new BigDecimal(s.replace(",", ""))` sau khi validate. Dấu phẩy và dấu chấm còn phụ thuộc locale (người Việt và người Đức viết `1.234,78`); dữ liệu đa locale thì dùng `NumberFormat` theo locale đó.

### Bài 3: Validate email

Khớp `hoanghai34@gmail.com`, `re123@ronin-engineer.com`, `abc.65@example.com`, `tree@earth.solar.uni`; không khớp `admin@`, `deer@forest`, `@ronin.dev`, `a%v@example.com`.

```java
static final Pattern EMAIL = Pattern.compile(
        "^[A-Za-z0-9._-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}$");
// 4 địa chỉ đầu: true; 4 địa chỉ sau: false
```

- Local part: chữ, số, `.`, `_`, `-`, ít nhất một ký tự (loại `@ronin.dev`).
- Domain: các label nối bằng dấu chấm, bắt buộc có một TLD từ hai chữ cái trở lên (loại `deer@forest` và `admin@`).

:::pitfall[Regex email "đúng chuẩn" vừa không tồn tại vừa không cần thiết]{level=mid}
Bài tập coi `a%v@example.com` là không hợp lệ, nhưng theo RFC 5322 thì `%` (cùng `+`, `!`, `#`...) là ký tự hợp lệ ở local part. Chặn `+` còn làm hỏng địa chỉ dạng `me+shop@gmail.com` mà nhiều người dùng thật. Regex bao trọn RFC dài hàng nghìn ký tự và vẫn không trả lời được câu hỏi duy nhất quan trọng: hộp thư có tồn tại và thuộc về người này không. Cách làm thực tế: regex lỏng (có đúng một `@`, domain có dấu chấm, độ dài tối đa 254), hoặc `@Email` của Bean Validation, rồi **gửi email xác nhận**. Regex trong bài vẫn còn lỗ, ví dụ chấp nhận `a..b@x.com`; với vai trò lọc thô thì chấp nhận được.
:::

## Câu hỏi phỏng vấn

### Junior

:::interview[`matches()`, `find()` và `lookingAt()` khác nhau thế nào?]{level=junior}
`matches()` yêu cầu **toàn bộ** input khớp pattern (tự neo hai đầu). `lookingAt()` yêu cầu khớp từ **đầu** input nhưng không cần đến cuối. `find()` tìm match **tiếp theo** ở bất kỳ vị trí nào, gọi lặp lại để lấy match kế tiếp. Validate dùng `matches()`; tìm hoặc trích xuất dùng `find()` hoặc `results()`. Dùng `find()` để validate mà quên `^...$` là bug kinh điển: `\d{6}` sẽ chấp nhận `"abc1234567"`.
:::

:::interview[Vì sao `"a.b.c".split(".")` trả về mảng rỗng?]{level=junior}
Tham số của `split` là regex, và `.` khớp mọi ký tự. Mọi ký tự đều là delimiter nên mọi phần tử đều rỗng, và `split` bỏ chuỗi rỗng ở cuối, còn lại mảng rỗng. Sửa: `split("\\.")` hoặc `split(Pattern.quote("."))`. Cùng loại bẫy: `|`, `$`, `+`, `*`.
:::

:::interview[Capturing group, non-capturing group và named group dùng khi nào?]{level=junior}
`(...)` vừa gom vừa nhớ đoạn khớp để lấy ra (`group(1)`) hoặc tham chiếu lại (`\1`, `$1`). `(?:...)` chỉ gom, dùng khi chỉ cần áp quantifier hay alternation cho một cụm. `(?<name>...)` là capturing group có tên, lấy bằng `group("name")` và thay thế bằng `${name}`; nên dùng khi pattern có nhiều nhóm, vì thêm một nhóm mới không làm lệch số thứ tự của các nhóm đã có.
:::

:::interview[`^` và `$` nghĩa là gì, và cờ `MULTILINE` thay đổi gì?]{level=junior}
Mặc định `^` là đầu input, `$` là cuối input (trong Java, `$` còn khớp trước một `\n` cuối cùng; dùng `\z` cho "đúng cuối"). Với `MULTILINE`, chúng khớp ở đầu và cuối **mỗi dòng**. `MULTILINE` không làm `.` khớp xuống dòng; việc đó là của `DOTALL`.
:::

### Mid

:::interview[Lookahead và lookbehind là gì? Cho một ví dụ cần đến chúng.]{level=mid}
Lookaround kiểm tra một điều kiện tại vị trí hiện tại mà không ăn ký tự, nên phần được kiểm tra không nằm trong match. Ví dụ: lấy số hộ chiếu khi số hộ chiếu và số căn cước cùng định dạng 8 chữ số: `(?<=passport (?:number|no): )\d{8}`. Ví dụ khác: kiểm tra mật khẩu có ít nhất một chữ số bằng `^(?=.*\d).{8,}$`. Trong Java, lookbehind phải có độ dài tối đa xác định được; khi có thể, một capturing group thường đơn giản và portable hơn.
:::

:::interview[Vì sao `replaceAll` với chuỗi thay thế đến từ người dùng có thể ném exception?]{level=mid}
Trong chuỗi thay thế, `$n` là tham chiếu nhóm và `\` là ký tự escape. Giá trị như `"$5"` hay `"C:\path"` sẽ ném `IndexOutOfBoundsException` hoặc `IllegalArgumentException`, hoặc âm thầm ra kết quả sai. Bọc giá trị bằng `Matcher.quoteReplacement`, hoặc dùng `String.replace` nếu không cần regex. Ngược lại, khi đưa text của người dùng vào **pattern**, bọc bằng `Pattern.quote` để ký tự đặc biệt không thành cú pháp regex.
:::

:::interview[`Pattern` có thread-safe không? Nên khai báo thế nào?]{level=mid}
`Pattern` bất biến và thread-safe, nên khai báo `private static final Pattern X = Pattern.compile(...)` rồi dùng chung. `Matcher` giữ trạng thái của một lần so khớp và không thread-safe: tạo mới cho mỗi lần dùng bằng `X.matcher(input)`, việc này rẻ. Các method `String.matches`, `replaceAll`, `split` (trừ đường tắt một ký tự) compile lại pattern mỗi lần gọi, nên tránh dùng chúng trên đường xử lý nóng.
:::

:::interview[Validate email bằng regex: bạn làm thế nào?]{level=mid}
Không cố viết regex "đúng RFC": nó rất dài, vẫn có chỗ lệch giữa các RFC, và không chứng minh được hộp thư tồn tại. Mình dùng một kiểm tra lỏng (một `@`, domain có dấu chấm, giới hạn độ dài, hoặc `@Email` của Bean Validation), chuẩn hoá (trim, lowercase phần domain), rồi gửi email xác nhận. Không chặn ký tự hợp lệ như `+`, vì người dùng thật hay dùng `me+tag@gmail.com`.
:::

### Senior

:::interview[Một đồng nghiệp nói "engine regex của Java không tốt, cứ dùng JavaScript trên regex101". Bạn phản hồi thế nào?]{level=senior}
`java.util.regex` có nhiều tính năng (possessive, atomic group, lớp Unicode, `\R`, giao lớp ký tự); khác biệt với JavaScript nằm ở API (không có cờ `g`, `matches()` tự neo), cách escape trong string literal, và giới hạn lookbehind. Thử trên flavor JavaScript rồi copy sang Java là đúng cách để ra bug. Nên thử trên flavor Java 8 của regex101 và khoá hành vi bằng unit test. Điểm yếu thật là engine backtracking: có pattern chạy theo thời gian mũ hoặc đa thức bậc cao, và Java không có timeout sẵn. Điểm yếu này cũng có ở JavaScript, Python, PCRE, nên đổi flavor không giải quyết được; cần thiết kế pattern cẩn thận, giới hạn độ dài input, hoặc dùng engine thời gian tuyến tính như RE2/J.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| regular expression | /ˈreɡjələr ɪkˈspreʃn/ | biểu thức chính quy | "A regular expression describes the shape of a string, not its meaning." |
| flavor | /ˈfleɪvər/ | biến thể cú pháp của một engine | "Always test the pattern in the same flavor that runs in production." |
| character class | /ˈkærəktər klæs/ | lớp ký tự `[...]` | "A negated character class is safer than a dot here." |
| quantifier | /ˈkwɒntɪfaɪər/ | bộ đếm số lần lặp | "The quantifier applies only to the token right before it." |
| anchor | /ˈæŋkər/ | neo vị trí (`^`, `$`, `\b`) | "Without anchors, find() accepts any string that merely contains a match." |
| word boundary | /wɜːrd ˈbaʊndri/ | ranh giới từ | "I added word boundaries so that car no longer matches inside carpet." |
| capturing group | /ˈkæptʃərɪŋ ɡruːp/ | nhóm bắt | "Named capturing groups make the extraction code self-documenting." |
| non-capturing group | /nɒn ˈkæptʃərɪŋ ɡruːp/ | nhóm chỉ để gom | "I only need grouping here, so I use a non-capturing group." |
| backreference | /ˈbækˌrefrəns/ | tham chiếu lại nhóm | "A backreference matches the same text, so it needs anchors to compare whole lines." |
| lookahead / lookbehind | /ˈlʊkəhed/ /ˈlʊkbɪhaɪnd/ | kiểm tra phía sau / phía trước | "Lookbehind asserts the label without including it in the match." |
| zero-width assertion | /ˈzɪərəʊ wɪdθ əˈsɜːrʃn/ | khẳng định không ăn ký tự | "Anchors and lookarounds are zero-width assertions." |
| greedy / lazy | /ˈɡriːdi/ /ˈleɪzi/ | tham / lười | "The greedy dot swallowed both quoted values; the lazy version stopped at the first quote." |
| escape | /ɪˈskeɪp/ | thoát ký tự đặc biệt | "Use Pattern.quote when the delimiter comes from configuration." |
| replacement string | /rɪˈpleɪsmənt strɪŋ/ | chuỗi thay thế | "Dollar signs in the replacement string are group references." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
