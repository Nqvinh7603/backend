---
title: Strings
goal: Cut, search, compare and build text without falling into the == trap.
minutes: 16
---

The expense tracker has a category called "Food". Somebody types `"  Food "`, presses Enter, and is told there is no such category. They look at the screen, read the word again, and it is right. The problem is the spaces around it, which do not show on the screen.

## Work with strings using strip, charAt and substring

The method `strip()` removes the spaces at both ends. The code below uses it with a few other string methods:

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

Java has many built-in methods for strings. To call one, write the variable, a dot, then the method. The six used above come up often:

| Method | Gives back |
| --- | --- |
| `strip()` | The string without the spaces at both ends |
| `length()` | The number of characters (most emoji count as 2). It has parentheses, unlike the `length` of an array |
| `charAt(0)` | The character at index 0 |
| `substring(3, 6)` | Characters 3, 4 and 5, stopping before 6. `substring(3)` goes to the end |
| `toUpperCase()` | The string in capitals |
| `contains("sữa")` | `true` if that piece is somewhere inside |

The last character is at `length() - 1`. Ask for a higher index and the program stops with an error, just as it does when you read past the last box of an array:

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

## Split a string on commas with split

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

`parts[2]` is the text `"45000"`, so it still has to go through `parseInt` before you can calculate. A few symbols such as `.` and `|` mean something special to `split`; to cut at those, write `"\\."` and `"\\|"`.

## Store the result of toUpperCase because String is immutable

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

Line 3 clearly calls `toUpperCase()`, and the output is still `lan`. A Java string never changes once it has been created; the word for that is immutable. Methods such as `toUpperCase()` and `strip()` leave the old string as it is and return the result separately. Line 3 creates `"LAN"` but does not store it in any variable. Line 5 assigns the new string to `name`, so this time the output is `LAN`.

Because it cannot change, one string can be shared in many places without a change in one place breaking another. The price is that joining with `+` in a long loop is slow, since every round copies all the old text into a new string. For that there is `StringBuilder`, which adds text at the end without copying everything again in every round:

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

## Compare strings with equals, not ==

The program asks whether to save the expense and compares the answer with `"yes"`. The user types exactly `yes`, and the code below compares in two ways:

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

As with arrays, a `String` variable only holds a reference, which says where the string is in memory. `==` checks whether two references point to the same place. The string that was typed and the one in your code are in two different places, so the result is `false`. `equals` compares the two strings character by character, so the result is `true`. To compare the content of strings, always use `equals`.

This bug is hard to spot because `==` sometimes does give `true`. Java uses one shared object for identical strings written directly in the code, so it works when you test with those and fails when a user types the text.

To `equals`, `"Yes"` and `"yes"` are different. If capitals should not matter, use `equalsIgnoreCase`.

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
