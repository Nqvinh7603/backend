---
title: Map and Set
goal: Look things up by key, and understand why something you put in may not be found.
minutes: 18
---

At the end of the month you want to know how much went on food and how much on transport. The first idea is one variable per category: `foodTotal`, `transportTotal`. Two days later there is a category "pets", and you have to open the code to add a third variable.

The contacts on your phone do not have that problem. You look up a name and get a number, and a new person is just one more line of data.

## Map stores keys and values, Set drops duplicates

In Java, the type that looks things up this way is `Map`. It keeps pairs, each with a key to look up and the value you get back. Here the key is the category name and the value is the total. `HashMap` is the most common kind of `Map`. Step through to see the two food expenses added under the same key:

```java trace
void main() {
    String[] categories = {"food", "transport", "food"};
    int[] amounts = {45000, 15000, 30000};
    Map<String, Integer> totals = new HashMap<>();
    for (int i = 0; i < categories.length; i++) {
        int old = totals.getOrDefault(categories[i], 0);
        totals.put(categories[i], old + amounts[i]);
    }
    IO.println("Food: " + totals.get("food"));
    IO.println("Fun: " + totals.get("fun"));

    Set<String> seen = new HashSet<>();
    IO.println(seen.add("food"));
    IO.println(seen.add("food"));
}
```

```output
Food: 75000
Fun: null
true
false
```

Each key appears once, and a `put` on an existing key replaces the old value. That is why the loop first reads the old number and then adds to it. These are the methods you will use a lot:

| Code | Meaning |
| --- | --- |
| `put(k, v)` | Set the value for a key |
| `get(k)` | Read the value; `null` if the key is missing |
| `getOrDefault(k, 0)` | Like `get`, but gives 0 if the key is missing |
| `containsKey(k)` | Is this key there? |
| `keySet()` | All the keys, for looping: `for (String key : totals.keySet())` |

The two lines in the loop are often shortened to `totals.merge(categories[i], amounts[i], Integer::sum)`: set the value if the key is new, otherwise add to it. `Integer::sum` hands the adding method to `merge`, and the lesson on lambdas explains the notation.

When you loop over a `HashMap`, do not count on any order. `LinkedHashMap` keeps the order in which keys were added, and `TreeMap` sorts by key.

The end of the example also uses a `Set`, which is like a map with only keys: it holds elements without duplicates. `add` returns `true` when the element is new and `false` when it was already there.

## HashMap finds a key with hashCode and equals

Strings work fine as keys. Now try a class of your own as the key:

```java run
class Category {
    String name;

    Category(String name) {
        this.name = name;
    }
}

record Group(String name) {}

void main() {
    Map<Category, Integer> byClass = new HashMap<>();
    byClass.put(new Category("food"), 45000);
    IO.println(byClass.get(new Category("food")));

    Map<Group, Integer> byRecord = new HashMap<>();
    byRecord.put(new Group("food"), 45000);
    IO.println(byRecord.get(new Group("food")));
}
```

```output
null
45000
```

You have only just called `put`, and yet with the class `get` gives `null`, while the record gives the right answer. To see why, look at how a `HashMap` finds a key.

It does not go through the pairs one by one. Inside a `HashMap` is an array, and each slot of that array is called a bucket and holds pairs. The map first calls the key's `hashCode()` to get an `int`, and from that number it works out which bucket the key belongs in. A bucket may hold several different keys, so next it calls `equals()` to find the right one. The class below replaces those two methods and prints a line each time one of them is called. The part `other instanceof Category that` means: if `other` is a `Category`, call it `that`.

```java run
class Category {
    String name;

    Category(String name) {
        this.name = name;
    }

    @Override
    public int hashCode() {
        IO.println("  hashCode of " + name);
        return name.hashCode();
    }

    @Override
    public boolean equals(Object other) {
        IO.println("  equals");
        return other instanceof Category that && name.equals(that.name);
    }
}

void main() {
    Map<Category, Integer> totals = new HashMap<>();
    IO.println("put");
    totals.put(new Category("food"), 45000);
    IO.println("get");
    IO.println(totals.get(new Category("food")));
}
```

```output
put
  hashCode of food
get
  hashCode of food
  equals
45000
```

The key used in `get` is a different object and the value is still found. The same `hashCode` leads the map to the right bucket, and `equals` confirms the match.

The class in the previous example has neither method. By default `equals` is true only when both variables point to one object, and two objects usually have different `hashCode`s, so the map looks in the wrong bucket and does not find the key. A record comes with both methods, computed from its fields.

This gives you a hard rule when you write them yourself: two objects that are `equals` must have the same `hashCode`. The reverse is not required, and two different keys may have the same `hashCode`. The simplest choice is a `record`, a `String` or an `enum` as the key, because they already have both methods right.

## HashMap cannot find a key that changed after put

A lookup also fails when the key is an object that can change, and you change it after `put`:

```java run
void main() {
    List<String> key = new ArrayList<>();
    key.add("food");
    Map<List<String>, Integer> totals = new HashMap<>();
    totals.put(key, 45000);
    key.add("transport");
    IO.println(totals.get(key));
    IO.println("Keys: " + totals.size());
}
```

```output
null
Keys: 1
```

On `put`, the map files the key in a bucket according to its `hashCode` at that moment. You add an element to `key`, its `hashCode` changes, and the map has no way of knowing that it should file it again. The 45,000 is still in the map, but `get` cannot find it. So choose keys that cannot change after they are created.

## Your turn

Add up the amounts for each category, and print the categories in the order they first appear.

## Check yourself

::::deep[What does `int total = totals.get("fun");` do when the key is missing?]
`get` returns `null`. Java has to take an `int` out of `null`, so it throws `NullPointerException`. Use `getOrDefault("fun", 0)`.
::::

::::deep[If every key returned 1 from `hashCode`, would the map be wrong?]
It would still be right, because `equals` tells the keys apart. But every key lands in one bucket, so the map has to search among all of them and gets slower.
::::

::::deep[How do you count how many different categories there are?]
Put every category name into a `Set` and call `size()`. Duplicates are ignored for you.
::::

## When an interviewer asks

:::interview[How does a HashMap find a key?]{level=junior}
**It uses `hashCode` to pick a bucket, then `equals` to find the exact key in that bucket.**

Because it only has to search one bucket, the average lookup time hardly changes as the map grows. That is why overriding `equals` means overriding `hashCode` too. Forget one of them and looking up a key with the same contents may find nothing.
:::
