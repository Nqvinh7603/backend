---
title: Encapsulation
goal: Keep an object from ever reaching a wrong state, whoever calls it.
minutes: 15
---

A wallet holds 100,000 đồng. You take out 500,000 and it now holds minus 400,000. No real wallet can do that, yet the program carries on as if nothing happened. If 20 places in the code take money out, you have to remember to check the balance in all 20.

## In plain words

**Encapsulation** means an object looks after its own data. Code outside that wants a change calls a method, and the method checks before it acts.

It works like taking out money at a bank counter. You do not reach into the safe yourself. You name an amount, and the clerk looks at your balance before handing it over. Every withdrawal goes through one place that knows the rules.

## Try it

With an open field, anyone can write to it:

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

Now let the wallet guard its own rule:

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

- `private`: only code inside the class `Wallet` may touch `balance`.
- `public`: code anywhere may call it.
- `withdraw` returns `false` when it refuses, and then the balance stays as it was.
- `getBalance` lets others see the balance without changing it. A method like this is called a **getter**.
- `= 100000` where the field is declared is the value every new wallet starts with.

## Inside the machine

The one who stops you is the compiler. When code in another class touches a `private` field, it refuses, so the wrong program never gets to run:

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

Here `main` sits in its own `class Main`, and that matters. When a file has a bare `void main()`, Java wraps the whole file in one big class. Code inside the same big class can still reach each other's `private` parts. With one class per file, as in real projects, `private` blocks exactly as shown.

The biggest gain is that you can **prove** something. Only `withdraw` changes `balance`, and it never takes more than there is. So the wallet cannot go negative. To be sure of it, you only read one class. Step through to see the first withdrawal refused and `balance` left alone.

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

What if you write neither `private` nor `public`? Then only code in the same **package** can use it. A package is a group of classes kept in one folder and named on the first line of the file, for example `package expensetracker;`. To be used from another package, a class must be `public` and be brought in with `import`. A one-file program does not need packages yet.

## Common mistakes

**A `private` field with a method that sets it to anything.**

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

Such a method is called a **setter**. It writes whatever it is given, so the door is locked but everyone has a key. Name methods after things that really happen, such as `withdraw` or `deposit`, and check the rule inside them.

**Ignoring the method's answer.** Write `wallet.withdraw(500000);` and print "Paid" on the next line, and it prints even though the wallet refused. Ask for the result: `if (wallet.withdraw(500000)) { … }`. In a few lessons you will meet **exceptions**, a way to report a failure that is harder for the caller to miss.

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
