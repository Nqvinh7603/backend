---
title: Solving a coding task in front of someone
goal: Follow a process from the task to working code, and say what you are thinking on the way.
minutes: 35
---

At home you can write it. With someone watching, your mind may go blank. That is when you need an order of steps, practised so often that you no longer have to think about it.

## In plain words

A coding task shows the interviewer **how you work**, and the code is only one part of that. It is like taking your motorbike to a mechanic: "I suspect this part, let me test it" is more reassuring than someone silently taking the engine apart.

Seven steps:

1. **Say the task back** in your own words.
2. **Ask about the input**: can it be empty, how big is it, are there duplicates?
3. **Do a small example by hand.**
4. **Write the most direct solution**, even if it is slow. Talk while you write.
5. **Say what it costs**: when the data is 10 times longer, how much more work is it?
6. **Improve it** if needed.
7. **Try some hard cases** yourself, aloud.

## Try it

The task: "Given a list of amounts and a budget, find two expenses that add up to exactly the budget."

**Steps 1 and 2.** "So I return the positions of two different expenses? If several pairs work, is any of them fine? What do I return if there is none? How long can the list be?" Suppose the answers are: yes, any pair, an empty array, and possibly very long.

**Step 3.** Amounts in thousands of đồng: `120, 45, 80, 35`, budget `125`. Try 120 with each number after it: 165, 200, 155, no luck. Try 45 with 80: 125. So positions 1 and 2.

**Step 4.** What we just did by hand is two nested loops:

```java run
import java.util.Arrays;

public class Main {
    static int[] findPair(int[] amounts, int budget) {
        for (int i = 0; i < amounts.length; i++) {
            for (int j = i + 1; j < amounts.length; j++) {
                if (amounts[i] + amounts[j] == budget) {
                    return new int[] {i, j};
                }
            }
        }
        return new int[0];
    }

    public static void main(String[] args) {
        int[] amounts = {120, 45, 80, 35};
        System.out.println(Arrays.toString(findPair(amounts, 125)));
    }
}
```

```output
[1, 2]
```

`j` starts at `i + 1`, so no expense is paired with itself.

## Inside the machine

**Step 5.** Count the pairs to try when there is no answer:

| Expenses | Two loops | One loop with a `HashMap` |
| --- | --- | --- |
| 10 | 45 pairs | 10 rounds |
| 1,000 | 499,500 pairs | 1,000 rounds |
| 10,000 | about 50 million pairs | 10,000 rounds |

Make the list 10 times longer and two loops do about 100 times the work. The short way to write that is **O(n²)**. One loop does 10 times the work, written **O(n)**.

**Step 6.** Standing at 80, we need 45, because `125 - 80 = 45`. "Have I seen 45, and where?" is something a `HashMap` answers without searching. So go through the list once and remember what you pass:

```java trace
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

public class Main {
    static int[] findPair(int[] amounts, int budget) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < amounts.length; i++) {
            Integer other = seen.get(budget - amounts[i]);
            if (other != null) {
                return new int[] {other, i};
            }
            seen.put(amounts[i], i);
        }
        return new int[0];
    }

    public static void main(String[] args) {
        int[] amounts = {120, 45, 80, 35};
        System.out.println(Arrays.toString(findPair(amounts, 125)));
    }
}
```

```output
[1, 2]
```

The keys of `seen` are amounts and the values are positions. The price is memory: the map may end up holding almost the whole list.

**Step 7.** Test it aloud: "With an empty list the loop never runs and I return an empty array. With 50 and 50 and a budget of 100, the second finds the first. A single 50 must not be paired with itself."

## Common mistakes

**Putting into the map before looking.** The last case above catches this one:

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    public static void main(String[] args) {
        int[] amounts = {50, 20};
        int budget = 100;
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < amounts.length; i++) {
            seen.put(amounts[i], i);
            Integer other = seen.get(budget - amounts[i]);
            if (other != null) {
                System.out.println(other + " and " + i);
            }
        }
    }
}
```

```output
0 and 0
```

The 50 was paired with itself. Look first, put afterwards.

**Rushing into code.** You finish, and only then find out you misread the task.

**Going silent when stuck.** Say where you are stuck: "I need to know whether I have seen this number, without searching again". That gives the interviewer something to help with.

## Your turn

The task: "In a list of transfer codes, find the first code that gets recorded a second time." For `A7, B2, C9, B2, A7` the answer is `B2`. If no code repeats, return `null`.

1. Set a timer for 25 minutes, start recording, and go through all seven steps aloud.
2. Write the two-loop version first. Once it works, write the one with a `Set`. Remember that `add` returns `false` when the element is already there.
3. Try an empty list, a single code, and a list with no repeats.
4. Listen to the recording and find any silence longer than 30 seconds.

You are done when both versions give the same results and you can say what each one costs. Do it again tomorrow from a blank page, then move on to [Practice](https://steelreed.com/en/practice/).

## Check yourself

::::deep[Why present the slow solution first, even when you have thought of the fast one?]
It shows that you understand the task, and gives you something to fall back on if the fast one gets stuck.
::::

::::deep[The list has 45 twice, and the second `put` overwrites the first position. Does that break the result?]
Not for this task, because any pair is fine. If the task wanted the earliest pair, it would, and you would put a key only when it is not there yet.
::::

::::deep[Time is up and the fast solution is not finished. What do you do?]
Say it clearly: the slow version works, and this is what the fast one still lacks. Slow and correct beats fast and unfinished.
::::

## When an interviewer asks

:::interview[How much time and memory does your solution use?]{level=junior}
**I go through the list once and each map lookup takes about the same time on average, so the time is O(n). The map can hold up to n elements, so the memory is O(n) too.**

The two loops are the other way round: O(n²) time, but almost no extra memory.
:::
