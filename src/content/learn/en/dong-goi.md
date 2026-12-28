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

No real wallet can hold minus 400,000, yet the program carries on. One `if` that checks the balance would fix this spot. The trouble is that 20 places in the code take money out, and you have to remember all 20.

## Go to the counter

A bank does not let customers reach into the safe. You name an amount, the clerk looks at your balance and then hands the money over, so every withdrawal passes one place that knows the rules. The wallet could use a counter like that:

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

The word `private` in front of `balance` means that only code inside the class `Wallet` may touch the field. `public` in front of the two methods is the opposite, code anywhere may call them. `getBalance` lets others see the balance without changing it, and methods like it are called getters. The `= 100000` next to the field is what every new wallet starts with.

An object that looks after its own data, and makes everyone go through its methods to change it: that is encapsulation.

A counter only helps if you listen to its answer. Write `wallet.withdraw(500000);`, print "Paid" on the next line, and it prints even though the wallet refused. Write `if (wallet.withdraw(500000)) { … }` instead. In a few lessons you will meet exceptions, a way to report a failure that is harder for the caller to miss.

## Who enforces private

The compiler does. When code in another class touches a `private` field, it refuses to compile, so the wrong program never gets to run:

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

Notice that `main` now sits in its own `class Main`. When a file has a bare `void main()`, Java wraps the whole file in one big class, and code inside the same big class can still reach each other's `private` parts. Try `wallet.balance = -400000` in the earlier example and it slips through. Real projects keep one class per file, and there `private` blocks exactly as shown here.

With neither `private` nor `public`, only code in the same package has access. A package is a group of classes kept in one folder and named on the first line of the file, for example `package expensetracker;`. To be used from another package, a class must be `public` and be brought in with `import`. A one-file program does not need packages yet.

## Knowing the wallet cannot go negative

If somebody asks whether the balance can ever drop below zero, you can now answer without reading the whole program. Only `withdraw` changes `balance`, and it never takes more than there is. Step through to see where the first withdrawal is stopped:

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

One extra method is enough to lose all that:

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

`setBalance` is a setter, and it writes whatever it is given. The door is locked, but everyone has a key. Many tools will generate a getter and a setter for every field; do not accept them out of habit. Name methods after things that really happen, such as `withdraw` or `deposit`, and check the rule inside.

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

The object cannot end up in a wrong state, and each rule lives in one place, so it is easy to change. Making fields `private` is only the tool. Add a plain setter for every field and the rules are bypassed again.
:::
