---
title: Map and Set
goal: Look things up by key, and understand why something you put in may not be found.
minutes: 18
---

You want to know how much each category cost this month. One variable per category means changing the code for every new category. You need a place where you hand in a category name and get its amount back.

## In plain words

A **map** keeps pairs of **key → value**. You hand over a key and get a value, like the contacts on your phone: give a name, get a number. Each key appears once. Put an existing key again and the new value replaces the old one.

A **set** keeps elements without duplicates. Adding something that is already there changes nothing.

## Try it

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

| Code | Meaning |
| --- | --- |
| `put(k, v)` | Set the value for a key |
| `get(k)` | Read the value; `null` if the key is missing |
| `getOrDefault(k, 0)` | Like `get`, but gives 0 if the key is missing |
| `containsKey(k)` | Is this key there? |
| `keySet()` | All the keys, for looping: `for (String key : totals.keySet())` |

For a `Set`, `add` returns `true` if the element is new and `false` if it was already there.

The two lines in the loop can be shortened to `totals.merge(categories[i], amounts[i], Integer::sum)`. It means: set the value if the key is new, otherwise add the new number to the old one. `Integer::sum` hands the adding method to `merge`. The Lambda lesson explains this notation.

When you loop over a `HashMap`, **no order is promised**. Use `LinkedHashMap` to keep the order in which keys were added, or `TreeMap` to sort by key.

## Inside the machine

Finding something in a list means checking elements one by one. A `HashMap` does not. Inside it is an array of **buckets**, and it asks the key two questions:

1. `hashCode()`: returns an `int` that stands for the key. For a `String` it is computed from the characters. From that number the map works out which bucket to go to.
2. `equals()`: a bucket may hold several different keys, so the map compares to find the one you asked for.

The class below prints a line whenever it is asked. `@Override` here replaces two methods every object already has. `other instanceof Category that` checks whether `other` is a `Category` and, if so, names it `that`.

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

The key used in `get` is a different object, yet the value is found. Equal keys give the same `hashCode`, so the map goes to the right bucket, and `equals` confirms the match. This is a hard rule: **two objects that are `equals` must have the same `hashCode`**. The reverse need not hold; two different keys may share a number.

`HashSet` uses the same mechanism, with keys and no values.

## Common mistakes

**Using a class without `equals` and `hashCode` as a key.**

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

By default, neither method of a class looks at the contents. `equals` is true only when both variables point to one object, and two objects usually have different `hashCode`s. A `record` comes with both methods, computed from its contents. So use a `record`, a `String` or an `enum` as a key.

**Changing a key after putting it in.** The map filed the key under its old `hashCode` and does not file it again:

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

The data is still in the map, but it cannot be found. A key should be something that never changes.

## Your turn

Add up the amounts for each category, and print the categories in the order they first appear.

## Check yourself

::::deep[What does `int total = totals.get("fun");` do when the key is missing?]
`get` returns `null`. Java has to take an `int` out of `null`, so it throws `NullPointerException`. Use `getOrDefault("fun", 0)`.
::::

::::deep[If every key returned 1 from `hashCode`, would the map be wrong?]
It would still be right, because `equals` tells the keys apart. But everything lands in one bucket, so the map can no longer go straight to the right place and gets slower.
::::

::::deep[How do you count how many different categories there are?]
Put every category name into a `Set` and call `size()`. Duplicates are ignored for you.
::::

## When an interviewer asks

:::interview[How does a HashMap find a key?]{level=junior}
**It uses `hashCode` to pick a bucket, then `equals` to find the exact key in that bucket.**

Because it goes straight to one bucket, the average lookup time hardly changes as the map grows. That is why overriding `equals` means overriding `hashCode` too. Forget one of them and looking up a key with the same contents may find nothing.
:::
