---
title: Encapsulation
goal: Keep an object from ever reaching a wrong state, whoever calls it.
minutes: 15
---

This wallet holds 100,000 đồng. Somebody writes a line that takes out 500,000:

```java run
class Wallet {
    int balance = 100000;
}

void main() {
    Wallet wallet = new Wallet();
    wallet.balance = wallet.balance - 500000;
    IO.println(wallet.balance);
}
```

```output
-400000
```

A wallet's balance must not be negative, yet the program carries on without an error. One `if` that checks the balance would fix this line. But if 20 places in the code take money out, you have to remember to add the `if` to all 20.

## A private field makes all code withdraw through withdraw()

A safer way is to stop outside code from changing `balance` directly. The class `Wallet` gets a method `withdraw`, which checks the balance before it subtracts. Every withdrawal has to call it, so the `if` is written only once:

```java run
class Wallet {
    private int balance = 100000;

    public boolean withdraw(int amount) {
        if (amount <= 0 || amount > balance) {
            return false;
        }
        balance = balance - amount;
        return true;
    }

    public int getBalance() {
        return balance;
    }
}

void main() {
    Wallet wallet = new Wallet();
    IO.println(wallet.withdraw(500000));
    IO.println(wallet.withdraw(30000));
    IO.println(wallet.getBalance());
}
```

```output
false
true
70000
```

The withdrawal of 500,000 is refused: `withdraw` returns `false` and the balance stays as it was. The 30,000 goes through.

The word `private` in front of `balance` means that only code inside the class `Wallet` may read or change the field. `public` in front of the two methods is the opposite, code anywhere may call them. `getBalance` lets others see the balance without changing it, and methods like it are called getters. The `= 100000` next to the field is what every new wallet starts with.

The object keeps its data `private`, and outside code has to call the object's methods to change it. This is called encapsulation.

The code that calls `withdraw` has to check what it returns. If you write `wallet.withdraw(500000);` and print "Paid" on the next line, the message appears even though the wallet refused. Write `if (wallet.withdraw(500000)) { … }` instead. In a few lessons you will meet exceptions, a way to report a failure that is harder for the caller to miss.

## The compiler rejects access to another class's private field

The compiler checks the `private` rule. When code in another class reads or changes a `private` field, the compiler reports an error and stops, so the wrong program never gets to run:

```java fails
class Wallet {
    private int balance = 100000;
}

class Main {
    void main() {
        Wallet wallet = new Wallet();
        wallet.balance = -400000;
    }
}
```

```output
error: balance has private access in Wallet
```

Notice that `main` now sits in its own `class Main`. When a file has `void main()` with no class around it, Java wraps the whole file in one big class, and code inside the same big class can still use each other's `private` fields. Try `wallet.balance = -400000` in the earlier example and the program runs without an error. Real projects usually keep one class per file, and there `private` blocks exactly as shown here.

With neither `private` nor `public`, only code in the same package has access. A package is a group of classes kept in one folder and named on the first line of the file, for example `package expensetracker;`. To be used from another package, a class must be `public` and be brought in with `import`. A one-file program does not need packages yet.

## A setter without checks defeats private

In the `Wallet` class above, only `withdraw` changes `balance`, and it never takes more than there is. Reading this one class is enough to be sure that the balance never drops below zero. Step through to see where the first withdrawal is stopped:

```java trace
class Wallet {
    private int balance = 100000;

    public boolean withdraw(int amount) {
        if (amount <= 0 || amount > balance) {
            return false;
        }
        balance = balance - amount;
        return true;
    }
}

void main() {
    Wallet wallet = new Wallet();
    boolean first = wallet.withdraw(500000);
    boolean second = wallet.withdraw(30000);
    IO.println(first + " " + second);
}
```

```output
false true
```

Add one method like `setBalance` below, and the balance can be negative again:

```java run
class Wallet {
    private int balance = 100000;

    public void setBalance(int balance) {
        this.balance = balance;
    }

    public int getBalance() {
        return balance;
    }
}

void main() {
    Wallet wallet = new Wallet();
    wallet.setBalance(-400000);
    IO.println(wallet.getBalance());
}
```

```output
-400000
```

`setBalance` is a setter, a method that assigns a new value to a field. It checks nothing, so code anywhere can set a negative balance even though `balance` is still `private`. Many tools will generate a getter and a setter for every field; do not add them out of habit. Name methods after what users really do, such as `withdraw` or `deposit`, and check the rule inside.

## Your turn

Write the withdraw method of an e-wallet with three rules. The wallet must refuse a bad withdrawal and leave the balance alone.

## Check yourself

::::deep[Why is a "wrong balance" bug quicker to find once the field is `private`?]
Only code inside `Wallet` can change `balance`. You read one class instead of searching the whole program.
::::

::::deep[A new rule says at most 5 million per withdrawal. How many places change?]
One, inside `withdraw`. The callers stay as they are, because they already receive `true` or `false`.
::::

::::deep[Should every field get a getter and a setter?]
No. Open up only what the outside really needs. A setter that checks nothing is almost the same as a `public` field.
::::

## When an interviewer asks

:::interview[What is encapsulation and why do we need it?]{level=junior}
**Encapsulation means an object guards its own data and allows changes only through methods that check the rules.**

The object cannot end up in a wrong state, and each rule lives in one place, so it is easy to change. Making fields `private` is not enough on its own. If every field gets a plain setter, the rules are bypassed again.
:::
