---
title: "Project: a number guessing game"
goal: Put variables, conditions, loops and methods together into a complete game.
minutes: 45
kind: project
---

You have learned variables, `if`, loops and methods, and you have Java installed. That is enough to write a game: the computer picks a secret number from 1 to 100, the player guesses, the computer answers too high or too low, and there are at most 7 turns.

## The rules and an example guessing game

Lines starting with `>` are typed by the player:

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

200 is out of range, so the computer only gives a reminder and does not count it as a turn.

## Split the guessing game into five steps

If you write everything before running it, it is hard to tell where it went wrong. Each step below is a program that runs and adds one small part to the one before:

1. One guess, one answer.
2. Keep guessing until correct, and count the turns.
3. Move the hint into a method.
4. Add the limit of 7 turns and reject numbers out of range.
5. Let the computer pick the secret number.

Until the end of step 4 the secret number is typed in on the first line. That way every run gives the same result, so you can check your work and the judge (the system that grades submissions automatically) can grade it.

## Step 1: compare the guess with if else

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

`IO.readln()` reads a line typed by the player, and `Integer.parseInt` turns that text into a number. Run the program three times, once for each branch of the `if`: guess 50, guess 80, guess 63. Move on when all three are right.

## Step 2: keep guessing with a while loop

Nobody knows how many guesses the player will need, so this step uses `while`. The variable `turns` counts them, and it is created outside the loop so that it is not reset to 0 in every round.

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

On a correct guess, `break` ends the loop at once. That leaves just two possibilities for the `if` below, too low or too high.

## Step 3: move the hint into a hint method

The loop body now runs the game and also picks the hint. The next step adds two more rules to it, so move the part that picks the hint into its own method now:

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

The output is identical to step 2, as it should be. Changing how code is written without changing what it does is called refactoring. Afterwards, run the old input again to make sure nothing broke.

## Step 4: limit the game to 7 turns and check the range

You write this step yourself and submit it to the judge. Add one rule at a time and run the program after each. The judged version prints its messages in Vietnamese; the exercise gives you the exact text to copy.

The first rule: for a number outside 1 to 100, print the reminder and do not count a turn. For the turn not to count, the check has to come before `turns++`.

The second rule: at most 7 turns. A wrong seventh guess still gets its hint, then the game says the turns are used up, shows the secret number and stops. You can change the condition of the `while` or add a second `break`. Either way, the code after the loop has to know whether the player won or lost, so that it prints the right message.

## Step 5: pick the secret number with Random

In the version on your own computer, replace the line that reads `secret` with these two:

```java
Random random = new Random();
int secret = random.nextInt(1, 101);
```

`new Random()` creates a random number generator. `nextInt(1, 101)` returns a whole number from 1 to 100, never 101. It follows the same rule as `substring`: the left number is included, the right number is not.

A compact file, one with just `void main()`, can use `Random` straight away. In the `public class Main` form, add `import java.util.Random;` at the top of the file so that Java knows where to find `Random`.

The player no longer sees the secret number, so print a line at the start inviting them to guess. In the version you submit, keep reading the number from the first line and print nothing extra.

## Check yourself

Set the secret number to 63 and play four games:

- Guess 63 first: correct in 1 turn.
- Guess 0, 101, then 63: two reminders, and still correct in 1 turn.
- Six wrong guesses, then a correct seventh: a win in 7 turns.
- Seven wrong guesses: seven hints, then the message that the turns are used up.

::::deep[Why are 7 turns always enough if you play well?]
Each time you guess the middle number, you rule out about half of what is left. 100 numbers become at most 50, then 25, 12, 6, 3 and 1. After six wrong guesses only one number remains, so the seventh is certain to be right. This is called binary search.
::::

::::deep[What if `turns++` comes before the range check?]
A player who types 200 by mistake loses a turn. The program reports no error; it just breaks the rules of the game. A mistake like this shows up only when you try that exact case.
::::

::::deep[Why does the submitted version read the secret number from the input and not use `Random`?]
The judge compares your output with a fixed answer, and a random number would give a different output each time. Tests at work follow the same idea: the random part is passed in from outside so that the test can control it.
::::

## Extra features for the guessing game

Pick a feature you like and build it on your own computer:

- After a game, ask whether to play again. If the player types `yes`, start a new one. Remember to compare strings with `equals`.
- Store the guesses in an array of 7 elements and print them at the end.
- Swap roles: you think of a number and the computer guesses. You answer `high`, `low` or `correct`, and the computer always guesses the middle.
