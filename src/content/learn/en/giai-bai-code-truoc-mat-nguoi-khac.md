---
title: Solving a coding task in front of someone
goal: Follow a process from the task to working code, and say what you are thinking on the way.
minutes: 35
---

At home you can write it. With someone watching, your mind goes blank and you type and delete, type and delete. It happens to good programmers too, and what helps is an order of steps, practised so often that you no longer have to think about it.

Today's task: "Given a list of amounts and a budget, find two expenses that add up to exactly the budget."

## Do not write code yet

Rush in and you often finish before finding out that you misread the task. First say it back in your own words, and ask about what it leaves out:

> So I return the positions of two different expenses? If several pairs work, is any of them fine? What do I return if there is none? How long can the list be?

Suppose the answers are: yes, any pair, an empty array, and possibly very long.

Then do a small example by hand. In thousands of đồng: `120, 45, 80, 35`, budget `125`. Trying 120 with each number after it gives 165, 200 and 155, no luck. Trying 45 with 80 gives 125. So the answer is positions 1 and 2.

## Slow but correct

What you just did by hand is two nested loops. Write that first, talking as you go:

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

Now say what it costs. With no answer in the list you have to try every pair: 45 pairs for 10 expenses, but already 499,500 for 1,000. Make the list 10 times longer and the work grows about 100 times, written O(n²) for short. The task said the list may be very long, so you need another way.

## Remember what you have passed

Standing at 80, you need 45, because `125 - 80 = 45`. "Have I seen 45, and where?" is something a `HashMap` answers at once, without searching. So one pass is enough, remembering each number as you go:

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

The keys of `seen` are amounts and the values are positions. A list 10 times longer now means only 10 times the work, written O(n). The price is memory, because the map may end up holding almost the whole list.

Passing the example is not the end. Look for hard cases yourself, aloud: with an empty list the loop never runs and you return an empty array. With two 50s and a budget of 100, the second finds the first. And what about a single 50? If you happen to put it into the map before looking, it gets paired with itself:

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

So look first, put afterwards.

## Say it when you are stuck

The interviewer wants to see how you work, and the code is only one part of that. When you take your motorbike to a mechanic, "I suspect this part, let me test it" is more reassuring than someone silently taking the engine apart. If you are stuck, say exactly where: "I need to know whether I have seen this number, without searching again". That gives them something to help with.

Here are the seven steps you just went through, for practice:

1. Say the task back.
2. Ask about the input: can it be empty, how big is it, are there duplicates?
3. Do a small example by hand.
4. Write the most direct solution.
5. Say what it costs.
6. Improve it if needed.
7. Try some hard cases yourself.

## Your turn

The task: "In a list of transfer codes, find the first code that gets recorded a second time." For `A7, B2, C9, B2, A7` the answer is `B2`. If no code repeats, return `null`.

1. Set a timer for 25 minutes, start recording, and go through all seven steps aloud.
2. Write the two-loop version first. Once it works, write the one with a `Set`. Remember that `add` returns `false` when the element is already there.
3. Try an empty list, a single code, and a list with no repeats.
4. Listen to the recording and find any silence longer than 30 seconds.

Do it again tomorrow from a blank page, then move on to [Practice](https://steelreed.com/en/practice/).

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
