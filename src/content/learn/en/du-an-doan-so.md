---
title: "Project: a number guessing game"
goal: Put variables, conditions, loops and methods together into a complete game.
minutes: 45
kind: project
---

So far every lesson has been a separate piece. This project puts the pieces together into a game that you can hand to somebody else to play.

## What you will build

The computer keeps a secret number from 1 to 100. The player guesses and the computer answers too high or too low. There are at most 7 turns. One game looks like this, where `>` marks what the player types:

```text
> 50
Too low
> 75
Too high
> 200
Only 1 to 100
> 63
Correct, 3 turns
```

200 is out of range, so it does not count as a turn.

## Break it down

Do not write the whole game at once. Each step below is a program that runs, and each one adds a single idea:

1. One guess, one answer.
2. Keep guessing until correct, and count the turns.
3. Move the hint into a method.
4. Add the limit of 7 turns and reject numbers out of range.
5. Let the computer pick the secret number.

Up to step 4, the secret number is **typed in on the first line**. That way every run gives the same result, which makes it possible for you to check your work and for the judge to grade it.

## Step 1: one guess

```java run stdin="63\n50"
void main() {
    int secret = Integer.parseInt(IO.readln());
    int guess = Integer.parseInt(IO.readln());
    if (guess < secret) {
        IO.println("Too low");
    } else if (guess > secret) {
        IO.println("Too high");
    } else {
        IO.println("Correct");
    }
}
```

```output
Too low
```

Run it three times, once per branch: guess 50, guess 80, guess 63. Move on when all three are right.

## Step 2: guess until correct

You cannot know how many guesses the player needs, so use `while`. The variable `turns` counts them. Create it outside the loop, or every round would start with a new one.

```java run stdin="63\n50\n75\n63"
void main() {
    int secret = Integer.parseInt(IO.readln());
    int turns = 0;
    while (true) {
        int guess = Integer.parseInt(IO.readln());
        turns++;
        if (guess == secret) {
            IO.println("Correct, " + turns + " turns");
            break;
        }
        if (guess < secret) {
            IO.println("Too low");
        } else {
            IO.println("Too high");
        }
    }
}
```

```output
Too low
Too high
Correct, 3 turns
```

On a correct guess, `break` leaves the loop at once. That leaves only two possibilities for the `if` below it: too low or too high.

## Step 3: move the hint into a method

The loop body does two jobs: it runs the game and it picks the hint. Move the second job into a method.

```java run stdin="63\n50\n75\n63"
String hint(int secret, int guess) {
    if (guess < secret) {
        return "Too low";
    }
    return "Too high";
}

void main() {
    int secret = Integer.parseInt(IO.readln());
    int turns = 0;
    while (true) {
        int guess = Integer.parseInt(IO.readln());
        turns++;
        if (guess == secret) {
            IO.println("Correct, " + turns + " turns");
            break;
        }
        IO.println(hint(secret, guess));
    }
}
```

```output
Too low
Too high
Correct, 3 turns
```

The output is the same as in step 2, and that is the point. Changing how code is written without changing what it does is called **refactoring**. Afterwards, run the old input again to make sure nothing broke.

## Step 4: the full rules

You write this step yourself and submit it to the judge. Two rules are left:

- **A number outside 1 to 100**: print the reminder and do not count a turn. So the check has to come **before** `turns++`.
- **At most 7 turns**: a wrong seventh guess still gets its hint, then the game prints that the turns are used up, shows the secret number and stops. Think about what the condition of the `while` should become, or where a second `break` should go.

Add one rule at a time and run the program after each. The judged version prints its messages in Vietnamese; the exercise gives you the exact text to copy.

## Step 5: let the computer choose

On your own computer, replace the line that reads `secret` with these two:

```java
Random random = new Random();
int secret = random.nextInt(1, 101);
```

`new Random()` creates a random number generator. `nextInt(1, 101)` gives a number from 1 up to but **not including** 101, so 1 to 100. It follows the same rule as `substring`: the left number is in, the right number is out.

A compact file, one with just `void main()`, can use `Random` straight away. If you write the `public class Main` form, add `import java.util.Random;` at the top of the file so that Java knows where to find `Random`.

The player no longer sees the secret number, so print a line inviting them to guess at the start. In the version you submit, keep reading the number from the first line and print nothing extra.

## Check yourself

Your game is right when all four of these work, with 63 as the secret number:

- Guess 63 first: correct in 1 turn.
- Guess 0, 101, then 63: two reminders, and still correct in 1 turn.
- Six wrong guesses, then a correct seventh: a win in 7 turns.
- Seven wrong guesses: seven hints, then the message that the turns are used up.

::::deep[Why are 7 turns always enough if you play well?]
Each time you guess the middle number, you rule out about half of what is left. 100 numbers become at most 50, then 25, 12, 6, 3 and 1. By the seventh turn only one number remains. This is called binary search.
::::

::::deep[What if `turns++` comes before the range check?]
A player who types 200 by mistake loses a turn. The program reports no error; it just breaks the rules of the game. A mistake like this shows up only when you try that exact case.
::::

::::deep[Why does the submitted version read the secret number from the input and not use `Random`?]
The judge compares your output with a fixed answer, and a random number would give a different output each time. Tests at work follow the same idea: the random part is passed in from outside so that the test can control it.
::::

## Go further

Pick one you like and build it on your own computer:

- After a game, ask whether to play again. If the player types `yes`, start a new one. Remember to compare strings with `equals`.
- Store the guesses in an array of 7 boxes and print them at the end.
- Swap roles: you think of a number and the computer guesses. You answer `high`, `low` or `correct`, and the computer always guesses the middle.
