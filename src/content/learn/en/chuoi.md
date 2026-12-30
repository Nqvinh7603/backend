---
title: Strings
goal: Cut, search, compare and build text without falling into the == trap.
minutes: 16
---

The expense tracker has a category called "Food". Somebody types `"  Food "`, presses Enter, and is told there is no such category. The problem is the spaces at both ends, which do not show on the screen.

## Work with strings using strip, charAt and substring

**A string (`String`) is a row of characters with indexes counted from 0. To call one of its methods, write the variable, a dot, then the method.**

```java run
void main() {
    String note = "  Cà phê sữa ";
    String clean = note.strip();
    IO.println(clean);
    IO.println(clean.length());
    IO.println(clean.charAt(0));
    IO.println(clean.substring(3, 6));
    IO.println(clean.toUpperCase());
    IO.println(clean.contains("sữa"));
}
```

```output
Cà phê sữa
10
C
phê
CÀ PHÊ SỮA
true
```

(`Cà phê sữa` is Vietnamese milk coffee. Letters with accents count as one character here.)

| Method | Gives back |
| --- | --- |
| `strip()` | The string without the spaces at both ends |
| `length()` | The number of characters (most emoji count as 2). It has parentheses, unlike the `length` of an array |
| `charAt(0)` | The character at index 0 |
| `substring(3, 6)` | Characters 3, 4 and 5, stopping before 6. `substring(3)` goes to the end |
| `toUpperCase()` | The string in capitals |
| `contains("sữa")` | `true` if that piece is somewhere inside |

A space is a character too. A single character has the type `char` and goes in single quotes: `'a'`. The last one is at `length() - 1`, and a higher index gives an error:

```java fails
void main() {
    String code = "abc";
    IO.println(code.charAt(3));
}
```

```output
java.lang.StringIndexOutOfBoundsException
```

If the user only presses Enter, you get an empty string, `""`, of length 0, and `charAt(0)` ends in this error too. Check the length before you take a character.

## Split a string on commas with split

**`split` cuts a line of text into an array of strings, at every separator.**

```java run
void main() {
    String line = "Food,beef noodle soup,45000";
    String[] parts = line.split(",");
    int amount = Integer.parseInt(parts[2]);
    IO.println(parts[1] + " cost " + amount + " đồng");
}
```

```output
beef noodle soup cost 45000 đồng
```

- `parts[2]` is the text `"45000"`, so it has to go through `parseInt` before you can calculate.
- `.` and `|` mean something special to `split`; to cut at those, write `"\\."` and `"\\|"`.

## Store the result of toUpperCase because String is immutable

**A Java string never changes once it has been created (it is immutable), so you have to assign a method's result to a variable.**

```java trace
void main() {
    String name = "lan";
    name.toUpperCase();
    IO.println(name);
    name = name.toUpperCase();
    IO.println(name);
}
```

```output
lan
LAN
```

Line 3 creates `"LAN"` but does not store it in any variable. Line 5 assigns the new string to `name`, so this time the output is `LAN`.

Joining with `+` in a long loop is slow, since every round copies all the old text into a new string. Use `StringBuilder` there: `append` adds text at the end, and `toString()` gives you the finished string. For a few pieces, `+` is fine.

```java run
void main() {
    StringBuilder bar = new StringBuilder();
    for (int i = 1; i <= 5; i++) {
        bar.append("*");
    }
    String result = bar.toString();
    IO.println(result);
}
```

```output
*****
```

## Compare strings with equals, not ==

**To compare the content of two strings, always use `equals`. `==` can give `false` even when the two strings are identical.**

The user types exactly `yes`:

```java run stdin="yes"
void main() {
    String answer = IO.readln();
    IO.println(answer == "yes");
    IO.println(answer.equals("yes"));
}
```

```output
false
true
```

| Comparison | What it compares |
| --- | --- |
| `==` | Whether two references point to the same place in memory |
| `equals` | The characters one by one; `"Yes"` and `"yes"` are different |
| `equalsIgnoreCase` | The characters one by one, ignoring capitals |

Sometimes `==` does give `true`, because identical strings written directly in the code share one object. Your own test works, and it fails when a user types the text.

## Your turn

Mask a phone number before it is printed on a receipt: keep the first 3 and the last 3 digits and replace the middle with `*`.

## Check yourself

::::deep[After `String s = " a "; s.strip();`, what is `s.length()`?]
Still 3. `strip()` returns a new string of length 1, but the code does not store it in any variable. You need `s = s.strip();`.
::::

::::deep[Why does `substring(0, 3)` give exactly 3 characters?]
It takes indexes 0, 1 and 2 and stops before 3. Because the right number is left out, the length is the difference between the two: 3 − 0. It also means `substring(0, 3)` and `substring(3)` fit together into the original string.
::::

::::deep[You try `"yes" == "yes"` and get `true`. So can you use `==`?]
No. Both strings are written directly in the code, so Java shares one object. A string read from the keyboard, read from a file or cut from another string is a separate object, and `==` gives `false`.
::::

## When an interviewer asks

:::interview[Why do you compare strings with equals and not ==?]{level=junior}
**`==` checks whether two variables point to the same object; `equals` on a `String` compares the characters.**

Two strings with the same content can be different objects, for example one from your code and one a user typed. `==` is sometimes `true` because strings written directly in the code are shared in an area called the string pool. Relying on that gives code that passes your own test and fails on real data.
:::
