---
title: Strings
goal: Cut, search, compare and build text without falling into the == trap.
minutes: 16
---

The expense tracker has a category called "Food". Somebody types `"  Food "`, presses Enter, and is told there is no such category. They look at the screen, read the word again, and it is right. What is wrong is the spaces around it, and nobody can see a space.

## Clean the ends, then cut out what you need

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

A string (`String`) is a row of characters. Each has an index counted from 0, like the boxes of an array, and a space is a character too. A single character has the type `char` and goes in single quotes: `'a'`.

Strings come with methods of their own. To call one, write the variable, a dot, then the method. The six used above come up often:

| Method | Gives back |
| --- | --- |
| `strip()` | The string without the spaces at both ends |
| `length()` | The number of characters (most emoji count as 2). It has parentheses, unlike an array's |
| `charAt(0)` | The character at index 0 |
| `substring(3, 6)` | Characters 3, 4 and 5, stopping before 6. `substring(3)` goes to the end |
| `toUpperCase()` | The string in capitals |
| `contains("sữa")` | `true` if that piece is somewhere inside |

The last character is at `length() - 1`. Ask for one beyond it and the program stops, just as it does past the last box of an array:

```java fails
void main() {
    String code = "abc";
    IO.println(code.charAt(3));
}
```

```output
java.lang.StringIndexOutOfBoundsException
```

Some people press Enter without typing anything. You then get an empty string, `""`, of length 0, and even `charAt(0)` ends in this error. Check the length before you take a character.

## One line, three facts

Data is often written on one line with commas in between. `split` cuts such a line into an array of strings:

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

`parts[2]` is the text `"45000"`, so it still has to go through `parseInt` before you can calculate. A comma is safe here, but a few symbols such as `.` and `|` mean something special to `split`; look them up before you use them.

## In capitals, yet still small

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

Line 3 clearly calls `toUpperCase()`, and the output is still `lan`. A Java string never changes once it has been created; the word for that is immutable. Every method that sounds as if it edits a string really hands you a new one. Line 3 creates `"LAN"` and drops it. Line 5 stores the new string in `name`, so this time you see a difference.

Because it cannot change, one string can be shared in many places without anyone spoiling it for the others. The price is that joining with `+` in a long loop is slow, since every round copies all the old text into a new string. For that there is `StringBuilder`, a scratch pad you keep adding to:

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

`append` writes at the end, and `toString()` gives you the finished string. For a few pieces, `+` is fine and easier to read.

## Typed correctly and still wrong

The spaces are gone. Next the program asks whether to save the expense, and the user types exactly `yes`:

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

As with arrays, the variable only holds the way to a string. `==` asks whether two of those lead to the same place. The string that was typed and the one in your code are in two places, so the answer is no. `equals` compares character by character, which is the question you meant to ask. Always compare strings with `equals`.

What makes this nasty is that `==` sometimes does give `true`. Java merges identical strings written directly in the code, so it works when you try it and fails when somebody else types the text.

To `equals`, `"Yes"` and `"yes"` are different. If capitals should not matter, use `equalsIgnoreCase`.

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
