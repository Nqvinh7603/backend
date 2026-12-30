---
title: Solving a coding task in front of someone
goal: Follow a process from the task to working code, and say what you are thinking on the way.
minutes: 35
---

At home you can write the code, but with someone watching you cannot think of anything. What helps is a fixed order of steps, practised until you know it by heart.

## Restate the task and work an example before writing code

**Say the task back, ask what it leaves out and work an example by hand, so you catch a misreading before coding.**

Today's task: "Given a list of amounts and a budget, find two expenses that add up to exactly the budget."

> So I return the positions of two different expenses? If several pairs work, is any of them fine? What do I return if there is none? How long can the list be?

Suppose the answers are: yes, any pair is fine, an empty array if there is none, and the list may be very long. Work by hand with `120, 45, 80, 35` (thousands of đồng) and a budget of `125`:

1. 120 plus each number after it gives 165, 200 and 155, and none of them is 125.
2. 45 plus 80 gives 125. The answer is positions 1 and 2 (counting from 0).

## Write the O(n²) solution with two loops first

**Write the slow but correct solution first, talking as you go, then work out how much time it takes.**

What you just did by hand is two nested loops:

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

With no answer you have to try every pair: 45 pairs for 10 expenses, 499,500 for 1,000. A list 10 times longer means about 100 times the work, written O(n²), which is too slow for a very long list.

## Use a HashMap to bring the time down to O(n)

**A `HashMap` tells you at once whether you have seen a number and where, so one pass through the list is enough.**

When you look at 80, you need to find 45, because `125 - 80 = 45`. The map stores the numbers seen so far, amount as key, position as value:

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

A list 10 times longer now means only 10 times the work, written O(n). In exchange, the map may hold almost the whole list in memory.

Once the example passes, look for hard cases and say them aloud:

- An empty list: the loop never runs and the method returns an empty array.
- Two 50s and a budget of 100: the first is already in the map when you reach the second.
- A single 50: if you put it into the map before looking, it gets paired with itself, as below.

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

So look in the map first, and put the number in afterwards.

## Say where you are stuck and follow the seven steps

**When you are stuck, say exactly where, because an interviewer cannot give a hint if you stay silent.**

For example: "I need to know whether I have seen this number, without searching again". Seven steps to practise:

1. Say the task back.
2. Ask about the input: can it be empty, how big is it, are there duplicates?
3. Do a small example by hand.
4. Write the simplest solution.
5. Say how much time and memory it takes.
6. Improve it if needed.
7. Try some hard cases yourself.

## Your turn

The task: "In a list of transfer codes, find the first code that gets recorded a second time." For `A7, B2, C9, B2, A7` the answer is `B2`. If no code repeats, return `null`.

1. Set a timer for 25 minutes, start recording, and go through all seven steps aloud.
2. Write the two-loop version first. Once it works, write the one with a `Set`, a collection with no duplicates. Remember that `add` returns `false` when the element is already there.
3. Try an empty list, a single code, and a list with no repeats.
4. Listen to the recording and find any silence longer than 30 seconds.

Do it again tomorrow from a blank page, then move on to [Practice](https://steelreed.com/en/practice/).

## Check yourself

::::deep[Why present the slow solution first, even when you have thought of the fast one?]
It shows that you understand the task, and if you get stuck on the fast one, you still have a solution that works.
::::

::::deep[The list has 45 twice, and the second `put` overwrites the first position. Does that break the result?]
Not for this task, because any pair is fine. If the task wanted the earliest pair, it would, and you would put a key only when it is not there yet.
::::

::::deep[Time is up and the fast solution is not finished. What do you do?]
Say it clearly: the slow version works, and this is what the fast one still lacks. A slow solution that is correct beats a fast one that does not run yet.
::::

## When an interviewer asks

:::interview[How much time and memory does your solution use?]{level=junior}
**I go through the list once and each map lookup takes about the same time on average, so the time is O(n). The map can hold up to n elements, so the memory is O(n) too.**

The two loops are the other way round: O(n²) time, but almost no extra memory.
:::
