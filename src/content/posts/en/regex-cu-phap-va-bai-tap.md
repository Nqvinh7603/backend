---
title: "Regex: syntax, the Java API and basic validation exercises"
description: "Regex for Java backends: the core syntax (character classes, quantifiers, anchors, groups, lookaround, flags) with the spots slides often get wrong, Pattern/Matcher, the traps in String.replaceAll/split, why \"Java's regex engine doesn't work well\" is the wrong takeaway, and three validation exercises: image file names, numbers, email."
date: 2026-11-18
area: java-core
level: mid
kind: concept
series: backend-advanced
tags: [regex, pattern-matcher, lookaround, named-groups, input-validation]
---

> **Regex** series: **1. Syntax, the Java API and validation exercises** · [2. Exercises: network configs, logs to CSV, lookbehind, duplicate lines](/en/posts/regex-bai-tap-log-lookbehind-dong-trung) · [3. The engine, backtracking and catastrophic backtracking](/en/posts/regex-engine-backtracking-va-redos) · [4. ReDoS in Java: outages and defences](/en/posts/redos-trong-java-su-co-va-phong-thu)

Backend work touches regex more often than you'd expect: `@Pattern` on request DTOs, pulling fields out of logs, a one-off reformat in VS Code, Nginx rules, alert rules, `grep` on a server. Writing a regex that works on the example in front of you is easy; writing one that **doesn't match what it shouldn't**, and that you can still read three months later, takes a solid grip on the syntax.

This post covers the core syntax, how to use regex in Java (`Pattern`, `Matcher`, and the `String` convenience methods that cause bugs), then solves three validation exercises. The larger exercises (network config, logs to CSV, lookbehind, duplicate lines) are in [part 2](/en/posts/regex-bai-tap-log-lookbehind-dong-trung); how the engine works is in [part 3](/en/posts/regex-engine-backtracking-va-redos), and why one regex can hang a service, plus how to defend against it, is in [part 4](/en/posts/redos-trong-java-su-co-va-phong-thu). Every pattern here was run on JDK 21. `String` basics are in [the arrays and strings post](/en/posts/mang-va-chuoi-java).

## 1. What regex is, and why every language has its own

A regular expression (regex) is a small language for describing the **shape** of a string. You give it a string and a pattern; it gives you back matches, plus the sub-groups inside each match. The four everyday uses:

- **Validation**: is this a well-formed order id, phone number, email?
- **Search**: which log lines contain `ERROR` and an error code like `PAY-\d+`?
- **Parsing**: pull the timestamp, user id and voucher id out of a log line.
- **Transformation**: turn every `2023-09-12` in a file into `12/09/2023`.

Think of regex syntax as an **interface** and each language's **engine** as an **implementation**. Java (`java.util.regex`), JavaScript, PCRE (PHP, Nginx), Python's `re`, POSIX (`grep`, `sed`) and RE2 (Go) share the core but differ in the details: is lookbehind supported, does `\w` include accented letters, does `$` match before a trailing `\n`, are there possessive quantifiers? Each variant is called a **flavor**. When you try a regex on regex101, pick the flavor of the place where it will actually run.

## 2. Core syntax

### 2.1. Literals, escaping and character classes

Ordinary characters match themselves: `car` matches "car". The **metacharacters** `. ^ $ * + ? ( ) [ ] { } | \` have special meaning; to match one literally, escape it with `\`, e.g. `\.` for a dot.

A **character class** `[...]` matches **one** character from a set:

| Syntax | Meaning | Example match |
|---|---|---|
| `[abc]` | one of a, b, c (same as `a\|b\|c`, but shorter and faster) | `b` |
| `[a-z]`, `[0-9]`, `[a-zA-Z0-9]` | one character in the range | `q`, `7` |
| `[^abc]` | one character **not** in the set (negation) | `x`, `1` |
| `[a-z.]` | inside a class, `.` is a literal dot, no escape needed | `.` |

The slides call `[abc]` an "optional item"; the proper name is **character class**. Watch the two meanings of `^`: at the start of a pattern it is an anchor, at the start of a class it means negation.

### 2.2. Shorthand classes and the dot

| Shorthand | Java default | Negated |
|---|---|---|
| `\d` | `[0-9]` | `\D` |
| `\w` | `[a-zA-Z_0-9]` | `\W` |
| `\s` | `[ \t\n\x0B\f\r]` | `\S` |
| `\h` | horizontal whitespace (space, tab, ...) | `\H` |
| `\R` | any line break: `\n`, `\r\n`, `\r`, ... | |
| `.` | any character **except a line terminator** | |

:::pitfall[The dot does not match a newline]{level=junior}
Plenty of material (the course slides included) says `.` means "any character". By default it means any character **except** a line terminator (`\n`, `\r`, ...). So `a.b` does not match `"a\nb"`. To make `.` match newlines, turn on `DOTALL` (inline `(?s)`), or use `[\s\S]`, which works in every flavor. This is the usual reason a regex that parses multi-line log entries (stack traces) works on the first line and then stops.
:::

:::til[In Java, `\w` and `\d` are ASCII-only by default]{level=mid}
In Java, `\w` does not match `é`, and `\d` does not match the Arabic-Indic digit `٣`. With `Pattern.UNICODE_CHARACTER_CLASS` (inline `(?U)`) both become Unicode-aware, at a small speed cost. On Vietnamese data, `\w+` splits "Nguyễn" into "Nguy" and "n". To match accented letters without the flag, use `\p{L}` (any Unicode letter) and `\p{M}` (combining marks, for text that isn't NFC-normalised).
:::

### 2.3. Quantifiers

| Quantifier | Meaning |
|---|---|
| `*` | zero or more |
| `+` | one or more |
| `?` | zero or one |
| `{n}` | exactly n |
| `{n,}` | at least n |
| `{n,m}` | between n and m |

A quantifier applies to the element **right before** it: `ab+` is an a followed by many b's, `(ab)+` is many "ab" pairs. Quantifiers are **greedy** by default (take as much as possible, then give back); add `?` to make them **lazy** (`*?`, `+?`), or `+` to make them **possessive** (`*+`, `++`). How the three behave inside the engine is the core of [part 3](/en/posts/regex-engine-backtracking-va-redos).

:::pitfall[`{n, m}` with a space is not a quantifier]{level=junior}
The slides write `{n, m}` with a space after the comma. In Java, `Pattern.compile("a{1, 3}")` throws `PatternSyntaxException: Unclosed counted closure`. In JavaScript, `/a{1, 3}/` doesn't complain; it treats the whole thing as literal text and only matches the string `a{1, 3}`, which is a silent bug. Write `{1,3}` with no space.
:::

### 2.4. Anchors and word boundaries

Anchors match a **position** and consume no characters:

- `^`: start of input (or start of each line with `MULTILINE`).
- `$`: end of input (or end of each line with `MULTILINE`). Without the flag, Java's `$` also matches right before a final `\n`; for "the very end" use `\z`.
- `\b`: a word boundary, where one side is `\w` and the other isn't. `\bcar\b` matches "car" in "my car" but not inside "carpet".

Missing anchors are the most common validation bug: `\d{6}` used with `find()` happily "matches" `"abc1234567xyz"`.

### 2.5. Groups, alternation and backreferences

- `(...)`: a **capturing group**. It groups tokens for a quantifier or an alternation, and remembers the matched text for later (`group(1)`).
- `(?<name>...)`: a **named group**, read with `group("name")`. Much easier to read once a pattern has three or more groups.
- `(?:...)`: a **non-capturing group**, grouping only, nothing remembered.
- `|`: **alternation**, match one of the branches. It has the lowest precedence: `^cat|dog$` means `(^cat)|(dog$)`, not `^(cat|dog)$`.
- `\1`, `\k<name>`: a **backreference**, matching **the exact text** the group captured. `\b(\w+) \1\b` finds doubled words like "is is".

### 2.6. Lookaround

Lookaround checks a condition at a position **without consuming characters**, so what it checks is not part of the match:

| Syntax | Name | Meaning |
|---|---|---|
| `X(?=Y)` | positive lookahead | X, if followed by Y |
| `X(?!Y)` | negative lookahead | X, if not followed by Y |
| `(?<=Y)X` | positive lookbehind | X, if preceded by Y |
| `(?<!Y)X` | negative lookbehind | X, if not preceded by Y |

Example: `\d+(?= VND)` on "Bob added 2000 VND" matches `2000` without the " VND"; on "$2000 fly" it matches nothing.

The slides also mention **IF condition THEN expression**: that's the conditional `(?(1)then|else)`, available only in PCRE, .NET and Python. Java throws `PatternSyntaxException: Unknown inline modifier`, and JavaScript doesn't have it either. In Java, use an alternation or split the job into two patterns.

:::pitfall[Java lookbehind needs a bounded maximum length, and sometimes fails silently]{level=senior}
Java only accepts a lookbehind whose maximum length can be determined. `(?<=(ab)+)c` is rejected at compile time ("Look-behind group does not have an obvious maximum length"). Worse: on the JDK 21 I tested, `(?<=passport\s*:\s*)\d+` (two `*` inside the lookbehind) **compiles fine but never matches**, not even `"passport:123"`, while `(?<=a\s*)b` (one `*`) works. Don't rely on that behaviour. Always bound the length: `(?<=passport\s{0,5}:\s{0,5})\d+` correctly matches `123`. Or use a capturing group instead of a lookbehind, which works in every flavor.
:::

### 2.7. Flags

| Flag (JS) | Java | Inline | Effect |
|---|---|---|---|
| `i` | `CASE_INSENSITIVE` | `(?i)` | case-insensitive |
| `m` | `MULTILINE` | `(?m)` | `^` and `$` match at the start and end of **every line** |
| `s` | `DOTALL` | `(?s)` | `.` also matches newlines |
| `g` | (none) | | return every match instead of stopping at the first |
| | `UNICODE_CHARACTER_CLASS` | `(?U)` | Unicode-aware `\w`, `\d`, `\b` |
| | `COMMENTS` | `(?x)` | ignore whitespace and allow `#` comments in the pattern |

:::pitfall[Java has no `g` flag, and `m` does not make the dot match newlines]{level=mid}
The `g` (global) flag is a JavaScript and regex101 concept. In Java, "every match" means calling `matcher.find()` in a loop or using `matcher.results()`; `replaceAll` already replaces every occurrence. Two flags get confused all the time: `MULTILINE` only changes what `^` and `$` mean (start and end of each line), while `DOTALL` is what makes `.` match `\n`. Parsing a multi-line log block usually needs both: `(?ms)`.
:::

## 3. Regex in Java

### 3.1. `Pattern` and `Matcher`

A `Pattern` is a compiled regex (immutable, thread-safe, so create it once and reuse it). A `Matcher` is the state of one matching run over one input (not thread-safe, create a fresh one each time).

```java
private static final Pattern ORDER_ID = Pattern.compile("ORD-(?<year>\\d{4})-(?<seq>\\d{6})");

Matcher m = ORDER_ID.matcher("refund ORD-2026-000123 approved");
if (m.find()) {
    String year = m.group("year");   // "2026"
    String seq  = m.group("seq");    // "000123"
    int start = m.start();           // where the match begins
}
```

The three matching methods differ in how much of the input must match:

| Method | Meaning | `\d+` on `"abc123"` | `\d+` on `"123abc"` |
|---|---|---|---|
| `matches()` | the **whole** input must match | false | false |
| `lookingAt()` | must match from the **start**, not necessarily to the end | false | true |
| `find()` | finds the **next** match anywhere | true | true |

`matches()` anchors both ends for you, so validation with `matches()` doesn't need `^...$`; with `find()` the anchors are mandatory.

Every match as a stream (Java 9+):

```java
List<String> ids = ORDER_ID.matcher(text).results()
        .map(r -> r.group(2))   // MatchResult has no group(String) before Java 20
        .toList();
```

### 3.2. Replacing, quoting and splitting

```java
"2023-09-12".replaceAll("(?<y>\\d{4})-(?<m>\\d{2})-(?<d>\\d{2})", "${d}/${m}/${y}"); // "12/09/2023"
```

In the replacement string, `$1` and `${name}` are group references and `\` is an escape character. Two common traps:

:::pitfall[The replacement string in `replaceAll` is not plain text]{level=mid}
`"price".replaceAll("price", "$5")` doesn't give you "$5"; it throws `IndexOutOfBoundsException: No group 5`, because `$5` means group 5. This blows up in production when the replacement comes from user data or configuration (prices, passwords containing `$` or `\`). When the replacement is data, wrap it in `Matcher.quoteReplacement(value)`. When you don't need regex at all, use `String.replace(CharSequence, CharSequence)`: it replaces **every** occurrence, literally (the name misleads people into thinking it only replaces the first).
:::

:::pitfall[`split(".")` returns an empty array]{level=junior}
The argument of `String.split` is a regex. `"a.b.c".split(".")` returns an **empty** array: `.` matches every character, so every piece is empty, and `split` drops trailing empty strings. Write `split("\\.")` or `split(Pattern.quote("."))`. Same story for `|`, `$`, `+`: `"a|b".split("|")` splits between every character. `Pattern.quote(s)` turns the whole string into a literal, which is handy when the delimiter comes from configuration.
:::

:::tradeoff[`String.matches/replaceAll/split` or a prebuilt `Pattern`]{level=mid}
- `String.matches`, `replaceAll`, `replaceFirst` and `split` **compile the pattern on every call**. `split` has a fast path: a single non-metacharacter delimiter (`","`), or two characters made of `\` plus a non-alphanumeric character (`"\\."`), bypasses the regex engine.
- A rough measurement on my machine (a loop of one million calls, not JMH): validating an email with `String.matches` took about 500 ns per call, with a prebuilt `static final Pattern` about 240 ns. The difference is compilation cost plus garbage.
- Choose: code that runs once (scripts, migrations, tests) can use the `String` methods for brevity. Code on the request path, inside loops or in a Kafka consumer should use a `private static final Pattern`.
:::

### 3.3. Escaping inside string literals

In Java the regex lives inside a string literal, so every regex `\` becomes `\\`: the regex `\d+\.\d+` becomes `"\\d+\\.\\d+"`, and matching a single real backslash needs `"\\\\"`. For long patterns:

- copy from regex101 (Java flavor) and let the IDE escape on paste (IntelliJ does this);
- split the pattern into named pieces, or use the `COMMENTS` flag to annotate it;
- put multi-line patterns in a text block (a text block does **not** remove the need to escape `\`; it only saves the string concatenation).

```java
private static final Pattern LOG_LINE = Pattern.compile("""
        ^(?<ts>\\S+)\\s+          # ISO-8601 timestamp
        (?<level>INFO|WARN|ERROR)\\s+
        (?<pid>\\d+)\\s+
        (?<logger>\\w+):\\s
        (?<msg>.*)$
        """, Pattern.COMMENTS | Pattern.MULTILINE);
```

With `COMMENTS`, whitespace in the pattern is ignored; whitespace you actually want to match must be written as `\s` or `\ `.

## 4. "Java's regex engine doesn't work well"?

The slides advise picking the JavaScript engine on regex101 because "Java's regex engine doesn't work well", and trying real code if regex101 complains. That advice needs correcting.

`java.util.regex` is a full-featured backtracking engine. It has things JavaScript only gained recently, or still lacks: possessive quantifiers, atomic groups `(?>...)`, `\R`, `\h`, `\G`, `\z`, Unicode classes `\p{...}`, class intersection and subtraction (`[a-z&&[^aeiou]]`). regex101 has a **Java 8** flavor; use it when the regex will run in Java.

The real differences between Java and JavaScript, which is where the "Java doesn't work" feeling comes from:

| Topic | Java | JavaScript |
|---|---|---|
| All matches | `find()` loop, `results()` | `g` flag, `matchAll` |
| Validation | `matches()` anchors the whole string | you write `^...$` yourself |
| Escaping | `\\` in string literals | `/\d/` written directly |
| Lookbehind | must have a bounded maximum length | any length |
| `\w`, `\d` | ASCII unless `(?U)` is on | ASCII; the `u` flag doesn't change `\w` |
| Possessive, atomic | yes | no possessive; atomic groups not widely available |
| Group references in replacements | `$1`, `${name}` | `$1`, `$<name>` |

Java's real weakness (shared with JavaScript, PCRE and Python) is elsewhere: they are all **backtracking** engines, so some patterns can run for a very long time on hostile input, and Java has no built-in timeout. That's the topic of [part 3](/en/posts/regex-engine-backtracking-va-redos) and [part 4](/en/posts/redos-trong-java-su-co-va-phong-thu).

:::pitfall[Test a regex in the flavor that will run it]{level=mid}
A regex that works on regex101 with the JavaScript flavor can fail to compile in Java (unbounded lookbehind, `{n, m}` with a space that JS treats as literal) or match differently (`$` before a final `\n`, `\w` and Unicode). The safe workflow: try it on regex101 in the flavor of the runtime (Java 8, PCRE2 for Nginx, POSIX ERE for `grep -E`), then write a Java unit test with both cases that **must match** and cases that **must not match**.
:::

## Exercises

Every solution below was run on JDK 21 (a file called `Exercises.java`, run with `java Exercises.java`); the output is shown with each solution.

### Exercise 1: Find image file names

Given a list of file names, one per line (`.git`, `students.json`, `flowers.jpg`, `deers.png`, `index.html`, `river.jpeg`, `db.sql`), find the ones that are images.

```java
static final Pattern IMAGE = Pattern.compile(
        "^[^/\\s]+\\.(?:jpe?g|png|gif|webp)$",
        Pattern.MULTILINE | Pattern.CASE_INSENSITIVE);

IMAGE.matcher(files).results().map(MatchResult::group).toList();
// [flowers.jpg, deers.png, river.jpeg]
```

- `MULTILINE` so `^` and `$` anchor per line; `CASE_INSENSITIVE` so `PHOTO.JPG` counts too.
- `[^/\s]+` instead of `.+`: a file name contains no `/` or whitespace. The negated class says exactly what's forbidden, and it can never run past a line boundary.
- `jpe?g` covers both `jpg` and `jpeg`. The extensions sit in `(?:...)` because we only need grouping, not capturing.
- Checking the extension does **not** prove a file is an image. For uploads, check the magic bytes or use a library such as Apache Tika.

### Exercise 2: Find numbers

One string per line: `1`, `123`, `1234.56`, `57890`, `1,234.78`, `1234A56`. Find the lines that are valid numbers: integers, decimals, and numbers with comma thousands separators; reject `1234A56`.

```java
static final Pattern NUMBER = Pattern.compile(
        "^(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?$", Pattern.MULTILINE);
// [1, 123, 1234.56, 57890, 1,234.78]
```

The integer part has two branches: with commas it must be proper groups of three digits (`1,234`, `12,345,678`, but not `12,34`); without commas it's `\d+`. The fractional part `(?:\.\d+)?` is optional. The anchors are what reject `1234A56`: drop them and `find()` will match the `1234` inside it.

In real code, don't stop at the regex: after validation, parse with `new BigDecimal(s.replace(",", ""))`. Separators also depend on locale (Vietnamese and German write `1.234,78`); for multi-locale input use a `NumberFormat` for that locale.

### Exercise 3: Validate email addresses

Match `hoanghai34@gmail.com`, `re123@ronin-engineer.com`, `abc.65@example.com`, `tree@earth.solar.uni`; reject `admin@`, `deer@forest`, `@ronin.dev`, `a%v@example.com`.

```java
static final Pattern EMAIL = Pattern.compile(
        "^[A-Za-z0-9._-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}$");
// first four: true; last four: false
```

- Local part: letters, digits, `.`, `_`, `-`, at least one character (rejects `@ronin.dev`).
- Domain: labels joined by dots, with a mandatory TLD of two or more letters (rejects `deer@forest` and `admin@`).

:::pitfall[A "fully correct" email regex doesn't exist and isn't needed]{level=mid}
The exercise treats `a%v@example.com` as invalid, but under RFC 5322 `%` (like `+`, `!`, `#`...) is legal in the local part. Blocking `+` also breaks addresses like `me+shop@gmail.com` that real users have. A regex that covers the whole RFC runs to thousands of characters and still can't answer the only question that matters: does this mailbox exist and belong to this person? The practical approach: a loose check (exactly one `@`, a dot in the domain, at most 254 characters), or Bean Validation's `@Email`, then **send a confirmation email**. The regex above still has holes, for example it accepts `a..b@x.com`; as a coarse filter that's acceptable.
:::

## Interview questions

### Junior

:::interview[How do `matches()`, `find()` and `lookingAt()` differ?]{level=junior}
`matches()` requires the **entire** input to match (it anchors both ends). `lookingAt()` requires a match starting at the **beginning** of the input, but not necessarily reaching the end. `find()` looks for the **next** match anywhere; call it repeatedly for subsequent matches. Use `matches()` for validation; use `find()` or `results()` for search and extraction. Validating with `find()` and forgetting `^...$` is the classic bug: `\d{6}` then accepts `"abc1234567"`.
:::

:::interview[Why does `"a.b.c".split(".")` return an empty array?]{level=junior}
The argument of `split` is a regex, and `.` matches any character. Every character is a delimiter, so every piece is empty, and `split` drops trailing empty strings, leaving an empty array. Fix: `split("\\.")` or `split(Pattern.quote("."))`. Same family of traps: `|`, `$`, `+`, `*`.
:::

:::interview[When do you use a capturing group, a non-capturing group and a named group?]{level=junior}
`(...)` groups and remembers the matched text so you can read it (`group(1)`) or refer back to it (`\1`, `$1`). `(?:...)` only groups; use it when you just need a quantifier or an alternation over several tokens. `(?<name>...)` is a capturing group with a name, read with `group("name")` and referenced as `${name}` in replacements; prefer it when a pattern has several groups, because adding a new group won't shift the numbers of the existing ones.
:::

:::interview[What do `^` and `$` mean, and what does `MULTILINE` change?]{level=junior}
By default `^` is the start of the input and `$` the end (in Java, `$` also matches before one final `\n`; use `\z` for "the very end"). With `MULTILINE`, they match at the start and end of **every line**. `MULTILINE` does not make `.` match newlines; that's `DOTALL`'s job.
:::

### Mid

:::interview[What are lookahead and lookbehind? Give an example that needs them.]{level=mid}
Lookaround checks a condition at the current position without consuming characters, so the checked part isn't in the match. Example: extracting passport numbers when passport and citizen ids share the same 8-digit format: `(?<=passport (?:number|no): )\d{8}`. Another: requiring at least one digit in a password with `^(?=.*\d).{8,}$`. In Java a lookbehind must have a bounded maximum length; where possible, a capturing group is simpler and more portable.
:::

:::interview[Why can `replaceAll` throw when the replacement comes from user data?]{level=mid}
In the replacement string, `$n` is a group reference and `\` is an escape. Values like `"$5"` or `"C:\path"` throw `IndexOutOfBoundsException` or `IllegalArgumentException`, or silently produce the wrong text. Wrap the value with `Matcher.quoteReplacement`, or use `String.replace` if you don't need regex. The other direction: when user text goes into the **pattern**, wrap it with `Pattern.quote` so special characters don't become regex syntax.
:::

:::interview[Is `Pattern` thread-safe? How should you declare it?]{level=mid}
`Pattern` is immutable and thread-safe, so declare `private static final Pattern X = Pattern.compile(...)` and share it. `Matcher` holds the state of one matching run and isn't thread-safe: create one per use with `X.matcher(input)`, which is cheap. `String.matches`, `replaceAll` and `split` (apart from the single-character fast path) recompile the pattern on every call, so keep them off hot paths.
:::

:::interview[How do you validate email addresses with regex?]{level=mid}
I don't try to write an "RFC-correct" regex: it's enormous, the RFCs themselves disagree in places, and it can't prove the mailbox exists. I use a loose check (one `@`, a dot in the domain, a length limit, or Bean Validation's `@Email`), normalise (trim, lowercase the domain), then send a confirmation email. I don't block legal characters like `+`, because real users rely on `me+tag@gmail.com`.
:::

### Senior

:::interview[A colleague says "Java's regex engine is bad, just use JavaScript on regex101". How do you respond?]{level=senior}
`java.util.regex` is feature-rich (possessive quantifiers, atomic groups, Unicode classes, `\R`, class intersection); the differences from JavaScript are in the API (no `g` flag, `matches()` anchors for you), escaping inside string literals, and the lookbehind restriction. Testing in the JavaScript flavor and pasting into Java is exactly how you get bugs. Test in regex101's Java 8 flavor and pin the behaviour with unit tests. The real weakness is backtracking: some patterns run in exponential or high-polynomial time, and Java has no built-in timeout. JavaScript, Python and PCRE share that weakness, so switching flavors doesn't help; you need careful patterns, input length limits, or a linear-time engine such as RE2/J.
:::

## Useful phrases for interviews

- "I always test a pattern in the flavor that will actually run it, and I pin it down with must-match and must-not-match unit tests."
- "Without anchors, `find()` accepts any string that merely contains a match, so for validation I use `matches()`."
- "The dot doesn't match newlines by default; for multi-line input I either enable `DOTALL` or use `[\s\S]`."
- "I prefer named groups because adding a group later doesn't shift the indices the code relies on."
- "When the replacement comes from data, I wrap it in `Matcher.quoteReplacement`; when the delimiter comes from config, I wrap it in `Pattern.quote`."
- "`Pattern` is immutable and thread-safe, so it lives in a static final field; `Matcher` is per call."
- "Java's engine isn't worse than JavaScript's; it's a different API with the same backtracking risk."
- "For email, a loose regex plus a confirmation email beats any RFC-complete pattern."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
