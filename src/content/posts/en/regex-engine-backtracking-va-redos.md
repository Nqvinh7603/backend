---
title: "Inside Java's regex engine: backtracking, possessive quantifiers and catastrophic backtracking"
description: "How Java's regex engine runs (one character at a time, left to right, backtracking), why car|carpet doesn't match carpet, greedy, lazy, possessive and atomic groups, how backtracking engines differ from linear-time engines like RE2, and real catastrophic-backtracking measurements on JDK 21: which textbook examples are outdated and which patterns still blow up."
date: 2026-11-18
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [regex, backtracking, catastrophic-backtracking, possessive-quantifier, re2]
---

> **Regex** series: [1. Syntax, the Java API and validation exercises](/en/posts/regex-cu-phap-va-bai-tap) · [2. Exercises: network configs, logs to CSV, lookbehind, duplicate lines](/en/posts/regex-bai-tap-log-lookbehind-dong-trung) · **3. The engine, backtracking and catastrophic backtracking** · [4. ReDoS in Java: outages and defences](/en/posts/redos-trong-java-su-co-va-phong-thu)

Most of the time, regex is write-and-forget. Then one day a request with a 40-character "full name" pins a thread at 100% CPU for seconds; a few dozen such requests drain the thread pool and the service stops answering. No exception, no error log, just a full CPU. That's **ReDoS** (Regular expression Denial of Service), and the root cause is how Java's regex engine (like JavaScript's, Python's and PCRE) works: **backtracking**.

This post opens up the engine: how it walks the pattern and the input, why `car|carpet` doesn't match "carpet", how greedy, lazy and possessive differ, and why some patterns run in exponential time, with real numbers: which textbook examples are outdated on modern Java, and which patterns still explode. Real ReDoS outages and how to defend against them in Java (a home-made timeout, input limits, RE2/J) are in [part 4](/en/posts/redos-trong-java-su-co-va-phong-thu). The numbers here were measured on JDK 21 (Apple Silicon, `java File.java`, crude timing loops rather than JMH), so read them as orders of magnitude, not precise benchmarks. Syntax and the Java API are in [part 1](/en/posts/regex-cu-phap-va-bai-tap).

## 1. How a backtracking engine works

### 1.1. One character at a time, left to right

`java.util.regex` is a **backtracking** engine (textbooks often call it an "NFA engine", though it's more accurately a depth-first search over a tree of choices). This is how it runs:

1. Try to start a match at position 0 of the input. Walk the pattern element by element, comparing against the input character by character, left to right.
2. At every choice point (a `|` branch, a quantifier that could take one more or one fewer character), take the first option and **remember** the others.
3. If continuing fails, **go back** (backtrack) to the most recent choice point and try its next option.
4. If every option at this starting position fails, move the start to position 1, then 2, and so on (that's what `find()` does).
5. The **first** path that reaches the end of the pattern is the match. The engine does not look for the "best" or "longest" match.

Step 5 explains the slide's `car|carpet` example. Find all matches in "carpet and car":

```java
Pattern.compile("car|carpet").matcher("carpet and car").results().map(MatchResult::group).toList();
// [car, car]
Pattern.compile("\\b(?:car|carpet)\\b").matcher("carpet and car").results().map(MatchResult::group).toList();
// [carpet, car]
```

At position 0, the `car` branch is tried first and succeeds, so the match is "car", even though "carpet" is longer and also matches. That's the **leftmost, first alternative wins** rule of backtracking engines. POSIX engines (`grep`, `awk`) follow **leftmost-longest** and would return "carpet". In Java there are two fixes: put the longer branch first (`carpet|car`), or add `\b` on both sides like the slide does. With `\b`, the `car` branch matches three characters and then hits `\b` between "r" and "p" (both are `\w`), fails, and the engine backtracks into the `carpet` branch.

:::pitfall[Alternation in Java picks the first branch that matches, not the longest]{level=mid}
With `car|carpet` on "carpet", Java (and JavaScript, PCRE, Python) returns "car". Common fallout: `(\d+|\d+\.\d+)` on "3.14" captures just "3"; parsing units with `(m|mm|cm)` turns "mm" into "m". Put the longer or more specific branch first, or anchor with `\b`, `$`, or a lookahead so the short branch fails when the token isn't finished.
:::

### 1.2. Backtracking by example

Pattern `\bapple(?:past(?:ry|e)|pie)\b`, input "Twenty popular recipes to make applepaste" and "Popular applepie recipe". Skip the starting positions that fail immediately at `\ba` (most positions fail on the first character, so they're cheap). For "applepaste":

| Step | Pattern part | Remaining input | Result |
|---|---|---|---|
| 1 | `\b` then `apple` | applepaste | matches 5 characters |
| 2 | branch 1: `past` | paste | matches "past" |
| 3 | sub-branch 1: `ry` | e | "e" is not "r", fail, go back to the latest choice point |
| 4 | sub-branch 2: `e` | e | matches |
| 5 | `\b` | (end of line) | matches, the match is "applepaste" |

For "applepie": `apple` matches, branch 1 `past` fails immediately on "i" versus "a", the engine backtracks and tries branch 2 `pie`, which matches, then `\b` matches. Result: `[applepaste, applepie]`.

```mermaid
flowchart LR
  S[apple] --> P[past]
  S --> Q[pie]
  P --> R[ry]
  P --> E[e]
  R -->|fail, go back| E
  E --> B[word boundary]
  Q --> B
```

Every time it backtracks, the engine needs to remember "where was I in the input, which branch was I on". Java keeps most of that on the **call stack** (the engine is a set of nodes calling each other recursively), which is why some patterns can throw `StackOverflowError` ([part 4](/en/posts/redos-trong-java-su-co-va-phong-thu)).

### 1.3. Greedy, lazy, possessive and atomic groups

The three kinds of quantifier differ in the order they try options and whether they allow going back at all:

| Kind | Syntax | Behaviour | `<.+>` on `<b>bold</b>` |
|---|---|---|---|
| Greedy | `*`, `+`, `?`, `{n,m}` | take as much as possible, give back one character at a time on failure | one match: `<b>bold</b>` |
| Lazy | `*?`, `+?`, `??` | take as little as possible, take one more at a time on failure | `<b>`, `</b>` |
| Possessive | `*+`, `++`, `?+` | take as much as possible and **never give back** | |

With greedy `<.+>`, `.+` eats to the end of the string, `>` fails, and the engine gives characters back until it reaches the last `>`. Lazy `<.+?>` works the other way: take one character, try `>`, if not, take another. Both can backtrack a lot. Better than either is to say exactly what you mean: `<[^>]+>` (anything but `>`), which leaves nothing to backtrack into.

Possessive quantifiers and **atomic groups** `(?>...)` are anti-backtracking tools: once that part has matched, the engine throws away every choice point inside it. `X*+` is equivalent to `(?>X*)`.

```java
Pattern.matches("a+a",  "aaa");   // true:  a+ gives back one "a" for the final a
Pattern.matches("a++a", "aaa");   // false: a++ eats all three and never gives back
Pattern.matches("\".*+\"", "\"abc\"");      // false: .*+ also eats the closing "
Pattern.matches("\"[^\"]*+\"", "\"abc\"");  // true
```

:::tradeoff[Greedy, lazy or possessive]{level=senior}
- **Greedy** is the default and right most of the time; it's cheap when the rest of the pattern rarely fails.
- **Lazy** fits when you want to stop at the **first** delimiter (`".*?"`), but it's not a cure for backtracking: on input without the closing delimiter, lazy still tries every length.
- **Possessive and atomic groups** cut backtracking entirely, so they're safe for performance, but they **change the meaning** when what follows needs characters back (`".*+"` never matches). Use them only when the protected part and what follows cannot share a character, e.g. `[^"]*+"` or `\d++\b`.
- My order of preference: negated character class first, possessive once the boundary is certain, lazy for whatever is left.
:::

## 2. Two engine families: backtracking and automata

There's a completely different way to run a regex: compile the pattern into an **automaton** (a Thompson NFA, a lazily built DFA) and walk the input **exactly once**, tracking every possible state at the same time. Running time is O(pattern size × input size) and never explodes exponentially. Examples: RE2 (C++, from Google), RE2/J (its Java port), Go's `regexp` package, Rust's `regex` crate, and the default mode of `grep`.

The price: features that need to "remember the past" or "look ahead" can't be expressed in a pure automaton, so they're dropped: **backreferences** (`\1`), **lookahead and lookbehind**, possessive quantifiers and atomic groups (which aren't needed anyway). Some engines claw back a little, e.g. Rust supports `\b` and anchors but not general lookaround.

:::tradeoff[Backtracking engine (java.util.regex) or linear-time engine (RE2/J)]{level=senior}
- **java.util.regex**: built into the JDK, feature-complete (backreferences, lookaround, possessive), fast on simple patterns. In exchange the worst case can be exponential, and there's no timeout.
- **RE2/J** (`com.google.re2j`, an API close to `Pattern`/`Matcher`): guarantees linear time, so it's safe when **the pattern or the input comes from outside**. In exchange it lacks backreferences and lookaround, adds a dependency, and can be slower than the JDK engine on ordinary patterns.
- Choose: patterns written and reviewed by the team, length-limited input, use the JDK. User-supplied regexes (advanced search, alert rules, admin filters) or large untrusted input, use RE2/J.
:::

## 3. Catastrophic backtracking

### 3.1. Why some patterns run in exponential time

Take `^(a+)+$` on `aaaa...a!` (n letters a followed by an exclamation mark). The pattern can't match because of the `!`. To conclude failure, a backtracking engine has to try **every way of splitting** the n a's into consecutive `a+` groups: `(aaaa)`, `(aaa)(a)`, `(aa)(aa)`, `(a)(a)(a)(a)`... There are 2^(n-1) ways. Every extra a doubles the work.

The warning sign: **two different ways** for the same stretch of input to match the same part of the pattern. Three common shapes:

- **Nested quantifiers** where the inner and outer part can both match the same character: `(a+)+`, `(\w*)*`, `(\w+\s?)*`.
- **Overlapping alternation**: `(a|aa)+`, `(\d+|\w+)*` (`\w` includes `\d`).
- **Adjacent overlapping parts** plus a failure point at the end: `.*.*=.*`, or `\s+$` used with `find()`. These aren't exponential but polynomial (n², n³); with input of a few dozen KB that's still enough to hang.

### 3.2. Measured on JDK 21: a surprise

I ran the classic patterns from books and ReDoS blog posts on JDK 21, with input `"a".repeat(n) + "!"`:

| Pattern | n = 20 | n = 26 | n = 30 |
|---|---|---|---|
| `(a+)+b` | 0 ms | 0 ms | 0 ms |
| `^(\w*)*$` (the slide's example) | 0 ms | 0 ms | 0 ms |
| `(a\|aa)+b` | 0 ms | 0 ms | 0 ms |
| `^(\w+\s?)*$` | 0 ms | 0 ms | 0 ms |

All practically instant. The reason: modern JDKs (from JDK 9, as far as I know) **memoize** group loops with `*` and `+`: once the engine knows "starting this loop at position i fails", it doesn't try again. So many textbook examples no longer reproduce on current Java.

But that mechanism only covers some shapes. These still explode on JDK 21:

| Pattern | n = 20 | n = 24 | n = 26 | n = 28 | n = 30 |
|---|---|---|---|---|---|
| `^(a+){2,30}$` (bounded repetition) | 9 ms | 152 ms | 622 ms | 2.4 s | 9.7 s |
| `^(a+)+\1$` (with a backreference) | 12 ms | 173 ms | 692 ms | 2.8 s | 11.4 s |
| `((a+)+)+$` (three levels of nesting) | 44 ms | 745 ms | 3.1 s | | |
| `^([a-zA-Z0-9]+[._-]?){1,20}@[a-z]+\.com$` | 18 ms | 258 ms | 1.0 s | 4.1 s | 15.7 s |
| `^(\w+\s?){1,20}$` | 16 ms | 219 ms | 869 ms | 3.4 s | 13.2 s |

Every two extra characters multiply the time by about four: the 2^n shape exactly. The last two rows are "normal-looking" sign-up form patterns: the author added a `{1,20}` limit "for safety" and pushed the pattern out of the zone memoization protects.

Memoization doesn't help with the polynomial shapes at all (input is n `x` characters, or n spaces followed by `x`, with `find()`):

| Pattern | n = 1,000 | n = 5,000 | n = 20,000 |
|---|---|---|---|
| `.*.*=.*` | 0.5–0.7 s | 50–87 s | (gave up, too slow) |
| `\s+$` | 6 ms | 76 ms | 630 ms |

:::til[On modern JDKs, many classic ReDoS examples are no longer slow]{level=senior}
`java.util.regex` on modern JDKs (measured on JDK 21) memoizes the failed positions of `*`/`+` group loops, so `(a+)+b` and `^(\w*)*$` (the slide's "avoid exponential" example) run instantly on JDK 21. Bounded repetition `{n,m}`, backreferences, three-level nesting, and polynomial patterns like `.*.*=.*` still blow up. Don't conclude a pattern is safe because `(a+)+` tested fast; measure your actual pattern with worst-case input, or analyse it with a tool.
:::

:::pitfall[Adding a `{1,20}` limit "for safety" can turn a pattern into a ReDoS]{level=senior}
`^(\w+\s?)*$` runs instantly on JDK 21 thanks to memoization, while `^(\w+\s?){1,20}$`, which looks stricter, takes 13 seconds on 30 a's plus a `!`. Bounded repetition of a group isn't memoized the way `*`/`+` are. The fix isn't a different quantifier; it's **removing the ambiguity**: `^\w+(?:\s\w+){0,19}$` requires exactly one whitespace between words, so every string has exactly one way to split. The fixed version runs in 0 ms at every n. Note that it changes the meaning slightly: the old one accepted trailing whitespace, the new one doesn't, so retest.
:::

## Exercises

### Exercise 1: Fix three vulnerable patterns

Task: the three patterns below run in a service. For each, give a hostile input, explain why it's slow, and write a fix that keeps the intent.

1. Internal email validation: `^([a-zA-Z0-9]+[._-]?){1,20}@[a-z]+\.com$`
2. Detecting trailing whitespace in a comment, with `find()`: `\s+$`
3. Filtering `key=value` config lines, with `find()`: `.*.*=.*`

Solution (measured on JDK 21):

1. Hostile input: 30 a's followed by `!`. The group `[a-zA-Z0-9]+[._-]?` has an optional separator, so a run of letters can be split across iterations in a huge number of ways, and bounded repetition `{1,20}` isn't protected by memoization. Measured: 15.7 s. The fix `^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*@[a-z]+\.com$` requires a separator between letter runs, so only one split remains: 0 ms. It still accepts `john.doe@acme.com` and `a-b_c@x.com`, and now also rejects `a..b@x.com` and `.a@x.com`, which is a reasonable tightening. If you need the 20-segment cap, check the length separately.
2. Hostile input: 20,000 spaces followed by an `x`. From each space, `\s+` eats the rest of the run and then `$` fails: O(n²) in total, measured at 630 ms. Fix: `(?<!\s)\s+$`, which may only start at the first whitespace of a run (0 ms), or drop the regex: `!s.equals(s.stripTrailing())`.
3. Hostile input: a 5,000-character line with no `=`. Three `.*` share the same stretch of input at every starting position: O(n³), measured at 87 s. Fix: `^[^=]*=.*`, or simply `line.indexOf('=') >= 0`.

## Interview questions

### Mid

:::interview[How do greedy, lazy and possessive quantifiers differ?]{level=mid}
Greedy (`*`) takes as much as possible, then gives back when what follows fails. Lazy (`*?`) takes as little as possible, then takes more. Possessive (`*+`) takes as much as possible and never gives back. Greedy and lazy can reach the same set of matches but try them in a different order, so they pick different matches (`<.+>` versus `<.+?>`). Possessive can change the result (`".*+"` never matches) but cuts backtracking completely.
:::

:::interview[Why does `car|carpet` on "carpet" return "car"?]{level=mid}
Java's backtracking engine tries branches in order and accepts the first one that leads to a successful match; it doesn't look for the longest. A POSIX engine follows leftmost-longest and would return "carpet". Fix: put the longer branch first (`carpet|car`) or anchor with `\b(?:car|carpet)\b`.
:::

:::interview[What is catastrophic backtracking, and how do you spot a dangerous pattern?]{level=mid}
It's when the number of paths the engine must try grows exponentially (or as a high-degree polynomial) with input length, usually when the match ultimately fails. Warning signs: the same stretch of input can match the same part of the pattern in several ways: nested quantifiers (`(a+)+`, `(\w+\s?)*`), overlapping alternation (`(a|aa)+`, `(\d+|\w+)*`), or adjacent `.*` (`.*.*=.*`). Fix it by removing the ambiguity: negated character classes, mandatory separators, possessive quantifiers or atomic groups.
:::

:::interview[What is an atomic group `(?>...)` for?]{level=mid}
Once an atomic group has matched, the engine discards every choice point inside it; if what follows fails, it doesn't go back inside to try alternatives. It prevents useless backtracking, and `X*+` is exactly `(?>X*)`. The catch: it can stop a pattern from matching at all if what follows needs characters back from the group, so use it only when the boundary is clear.
:::

### Senior

:::interview[How does RE2 differ from `java.util.regex`? When would you pick RE2/J?]{level=senior}
RE2 builds an automaton and walks the input once, so running time is always linear in the input length and it can't be ReDoS'd. In exchange it doesn't support backreferences or lookaround. I'd pick RE2/J when the pattern or the input comes from outside: users writing their own search or alert regexes, WAF rules, untrusted imported data. For reviewed internal patterns on length-limited input, the JDK engine is enough.
:::

:::interview[Textbook ReDoS examples like `(a+)+b` run instantly on your JDK 21. Is Java immune to ReDoS now?]{level=senior}
No. Modern JDKs memoize the failed positions of `*`/`+` group loops, so the classic examples don't reproduce. But bounded repetition (`(X+\s?){1,20}`), backreferences and three-level nested quantifiers are still exponential, and polynomial patterns like `.*.*=.*` or `\s+$` with `find()` are still quadratic or cubic. I measured 13 seconds for `^(\w+\s?){1,20}$` on 30 characters. You have to test your actual pattern with hostile input, or use SonarQube or CodeQL to flag it.
:::

## Useful phrases for interviews

- "A backtracking engine explores one path at a time and goes back to the last choice point when it fails."
- "Java takes the first alternative that works, not the longest, so I put the more specific branch first."
- "The fix isn't a different quantifier; it's removing the ambiguity so each input has exactly one way to match."
- "A negated character class says what I mean and leaves nothing for the engine to backtrack into."
- "Possessive quantifiers cut backtracking, but they change the semantics, so I only use them when the boundary is certain."
- "RE2 trades backreferences and lookaround for a linear-time guarantee."
- "Modern JDKs memoize star and plus loops, so the textbook examples are fast, but bounded repetition still blows up."
- "Every two extra characters quadrupled the time, which is the exponential signature."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
