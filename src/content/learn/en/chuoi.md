---
title: Strings
goal: Cut, search, compare and build text without falling into the == trap.
minutes: 16
---

A user types the category `"  Food "` with a few extra spaces. Your program compares it with `"Food"` and says there is no such category. On the screen the two look exactly the same.

## In plain words

A **string** (`String`) is a row of characters, written in double quotes. Every character has an index that starts at 0, like the boxes of an array. A single character has the type `char` and is written in single quotes: `'a'`.

Strings come with many methods of their own. You call them with a dot: `note.length()` asks the string `note` how long it is.

## Try it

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

(`Cà phê sữa` is Vietnamese iced milk coffee. Letters with accents count as one character here.)

| Method | Gives back |
| --- | --- |
| `strip()` | The string without the spaces at both ends |
| `length()` | The number of characters, spaces included (most emoji count as 2). Strings need the parentheses, arrays do not |
| `charAt(0)` | The character at index 0 |
| `substring(3, 6)` | From index 3 up to but **not including** 6, so 3, 4 and 5. `substring(3)` goes to the end |
| `toUpperCase()` | The string in capitals |
| `contains("sữa")` | `true` if that piece is somewhere inside |

`split` cuts a string into an array wherever it finds the separator you choose. (A few symbols, such as `.` and `|`, have a special meaning here. The comma does not.) A line of the expense tracker could be read like this:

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

## Inside the machine

Once created, a string **never changes** (it is immutable). The methods above never edit the old string. When the text has to change, they give you a new one.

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

Line 3 does create `"LAN"`, but nobody keeps it, so it is lost. Line 5 stores the new string in the variable `name`. The variable can change; the string itself cannot.

Java does this so that many places can share one string without one of them changing it under the others. The price shows when you join strings with `+` in a long loop: every round creates a new string and copies all the old text into it. In that case use a `StringBuilder`, a scratch pad you can keep adding to:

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

`new StringBuilder()` creates an empty pad, `append` writes at the end, and `toString()` gives you the finished string. For joining a few pieces, `+` is fine.

## Common mistakes

**Comparing strings with `==`.** Here the user types `yes`:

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

A string is an object, and the variable only holds the way to it. `==` asks "do both lead to the same string?". The string the user typed and the one in your code are two separate strings, so the answer is no. `equals` is what compares character by character. **To compare strings, always use `equals`.**

This mistake slips through because `==` sometimes gives `true`. When two identical strings are written directly in the code, Java shares one between them. It works in your own test and fails when somebody types the text.

`equals` cares about capitals: `"Yes"` is not `"yes"`. To ignore them, use `equalsIgnoreCase`.

**Asking for a character that is not there.** `"abc"` has length 3, so its last index is 2:

```java fails
void main() {
    String code = "abc";
    IO.println(code.charAt(3));
}
```

```output
java.lang.StringIndexOutOfBoundsException
```

The last character is always at `code.length() - 1`. A user can also enter an empty string (`""`, no characters), and then even `charAt(0)` fails, so check the length first.

## Your turn

Mask a phone number before it is printed on a receipt: keep the first 3 and the last 3 digits and replace the middle with `*`.

## Check yourself

::::deep[After `String s = " a "; s.strip();`, what is `s.length()`?]
Still 3. `strip()` returns a new string of length 1, but nobody stores it. You need `s = s.strip();`.
::::

::::deep[Why does `substring(0, 3)` give exactly 3 characters?]
It takes indexes 0, 1 and 2 and stops before 3. Because the right number is left out, the length is the difference between the two: 3 − 0. It also means `substring(0, 3)` and `substring(3)` fit together into the original string.
::::

::::deep[You try `"yes" == "yes"` and get `true`. So can you use `==`?]
No. Both strings are written directly in the code, so Java shares one object. A string read from the keyboard, read from a file or cut from another string is a separate object, and `==` gives `false`.
::::

## When an interviewer asks

:::interview[Why do you compare strings with equals and not ==?]{level=junior}
**`==` asks whether two variables lead to the same object; `equals` on a `String` compares the characters.**

Two strings with the same content can be different objects, for example one from your code and one a user typed. `==` is sometimes `true` because strings written directly in the code are shared in an area called the string pool. Relying on that gives code that passes your own test and fails on real data.
:::
