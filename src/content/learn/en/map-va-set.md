---
title: Map and Set
goal: Look things up by key, and understand why something you put in may not be found.
minutes: 18
---

To know how much went on food and on transport, you create one variable per category: `foodTotal`, `transportTotal`. Two days later there is a category "pets", and you have to open the code to add a third. In the contacts on your phone, a new person is just one more line.

## Map stores keys and values, Set drops duplicates

**A `Map` keeps pairs, each with a key to look up and the value you get back. A `Set` holds elements without duplicates.**

Here the key is the category name and the value is the total. `HashMap` is the most common kind of `Map`. Step through to see the two food expenses added under the same key:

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
| `put(k, v)` | Set the value for a key, replacing the old one if there is one |
| `get(k)` | Read the value; `null` if the key is missing |
| `getOrDefault(k, 0)` | Like `get`, but gives 0 if the key is missing |
| `containsKey(k)` | Is this key there? |
| `keySet()` | All the keys, for looping: `for (String key : totals.keySet())` |
| `add` on a `Set` | Gives `true` when the element is new, `false` when it was already there |

The two lines in the loop are often shortened to `totals.merge(categories[i], amounts[i], Integer::sum)`. `Integer::sum` hands the adding method to `merge`; the lesson on lambdas explains the notation.

When you loop over a `HashMap`, do not count on any order. `LinkedHashMap` keeps the order in which keys were added, and `TreeMap` sorts by key.

## HashMap finds a key with hashCode and equals

**`HashMap` finds a key with `hashCode` and `equals`. If a class has neither, looking up with a new object finds nothing.**

Try a class of your own and a record as keys:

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

Inside a `HashMap` is an array, and each slot is called a bucket and holds pairs. It finds a key in two steps:

1. Call the key's `hashCode()` to get an `int`, and work out the bucket from it.
2. Call `equals()` to find the right key, because a bucket may hold several different ones.

The class below replaces those two methods and prints a line each time one is called. `other instanceof Category that` means: if `other` is a `Category`, call it `that`.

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

| Key | Why it is found or not |
| --- | --- |
| A class with neither method | Not found. Two objects usually have different `hashCode`s, so the map looks in the wrong bucket, and `equals` is true only when both variables point to one object |
| A class with both methods, or a record | Found. Both methods are computed from the fields, and a record comes with them |

When you write them yourself, two objects that are `equals` must have the same `hashCode`. Two different keys may share a `hashCode`. The simplest choice is a `record`, a `String` or an `enum` as the key.

## HashMap cannot find a key that changed after put

**Choose keys that cannot change. If you change a key after `put`, `get` no longer finds its data.**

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

On `put`, the map files the key in a bucket according to its `hashCode` at that moment. You add an element to `key`, its `hashCode` changes, and the map does not know to file it again. The 45,000 is still in the map but cannot be looked up.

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
