# Arrays and dictionaries
@id u4
@blurb Storing many values: lists, lookups and lambdas.

Real games juggle collections: enemies on screen, items in a bag, scores on a leaderboard. GDScript's two workhorses are the **Array** and the **Dictionary**.

=== u4-arrays | Arrays | 1
--- body
### An ordered list

```gdscript
var party = ["Ada", "Bo", "Cy"]
print(party[0])      # Ada   (indexes start at 0)
print(party[-1])     # Cy    (negative counts from the end)
print(party.size())  # 3
```

Arrays can grow and shrink:

```gdscript
party.append("Di")        # add to the end
party.insert(1, "Eve")    # put at index 1
party.remove_at(0)        # remove by index
party.erase("Cy")         # remove by value
```

Reading an index that doesn't exist is an error ("Out of bounds"). Check `size()` first.

> Arrays are passed **by reference**: if a function changes an array you gave it, you see the change too. Use `arr.duplicate()` when you need a separate copy.

### Your task

- `first_and_last(arr)` returns a new array with the first and last elements, e.g. `[3, 9]` for `[3, 5, 9]`. For an empty array, return `[]`.
- `add_twice(arr, item)` appends `item` to `arr` **two times** and returns the array.
--- starter
extends Node

func _ready():
    print(first_and_last([3, 5, 9]))
    print(add_twice(["a"], "b"))

func first_and_last(arr):
    return []

func add_twice(arr, item):
    return arr
--- solution
extends Node

func _ready():
    print(first_and_last([3, 5, 9]))
    print(add_twice(["a"], "b"))

func first_and_last(arr):
    if arr.size() == 0:
        return []
    return [arr[0], arr[-1]]

func add_twice(arr, item):
    arr.append(item)
    arr.append(item)
    return arr
--- checks
expect: first_and_last([3, 5, 9]) => [3, 9]
expect: first_and_last(["solo"]) => ["solo", "solo"]
expect: first_and_last([]) => []
expect: add_twice(["a"], "b") => ["a", "b", "b"]
run: var bag = [1]; add_twice(bag, 2); return bag => [1, 2, 2]
--- hints
- `arr[-1]` is the last element.
- Guard against empty arrays with `if arr.size() == 0:` (or `if arr.is_empty():`).

=== u4-array-loops | Looping over arrays | 2
--- body
### Visiting every element

```gdscript
var prices = [5, 12, 3]
for p in prices:
    print(p)
```

If you need the **index** too, loop over `range(arr.size())`:

```gdscript
for i in range(prices.size()):
    print(i, ": ", prices[i])
```

### Classic patterns

**Total**: start at 0 and add.

**Maximum**: start with the first element and replace it whenever you see something bigger:

```gdscript
var best = arr[0]
for x in arr:
    if x > best:
        best = x
```

Arrays have built-in `.max()` and `.min()`, but writing them yourself is how you learn to write the loops that *aren't* built in.

### Your task

Without using `.max()`, `.min()` or `.find()`:

- `total(arr)` returns the sum of all numbers.
- `index_of_max(arr)` returns the **index** of the largest number. If there's a tie, return the first one. Assume the array isn't empty.
- `count_above(arr, limit)` returns how many numbers are strictly greater than `limit`.
--- starter
extends Node

func _ready():
    var scores = [40, 95, 12, 95, 60]
    print(total(scores), " ", index_of_max(scores), " ", count_above(scores, 50))

func total(arr):
    return 0

func index_of_max(arr):
    return 0

func count_above(arr, limit):
    return 0
--- solution
extends Node

func _ready():
    var scores = [40, 95, 12, 95, 60]
    print(total(scores), " ", index_of_max(scores), " ", count_above(scores, 50))

func total(arr):
    var sum = 0
    for x in arr:
        sum += x
    return sum

func index_of_max(arr):
    var best := 0
    for i in range(1, arr.size()):
        if arr[i] > arr[best]:
            best = i
    return best

func count_above(arr, limit):
    var count := 0
    for x in arr:
        if x > limit:
            count += 1
    return count
--- checks
expect: total([40, 95, 12, 95, 60]) => 302
expect: total([]) => 0
expect: index_of_max([40, 95, 12, 95, 60]) => 1
expect: index_of_max([1, 2, 3]) => 2
expect: index_of_max([7]) => 0
hidden expect: index_of_max([-5, -2, -9]) => 1
expect: count_above([40, 95, 12, 95, 60], 50) => 3
expect: count_above([1, 2], 5) => 0
nosource: \.(max|min|find)\( => Write the loops yourself, without .max(), .min() or .find().
--- hints
- For `index_of_max`, remember the *index* of the best so far, not the value.
- Start `best` at `0` and loop from index 1.

=== u4-array-methods | Array toolbox | 2
--- body
### Built-in helpers

| Method | Does |
|---|---|
| `arr.has(x)` | `true` if `x` is in the array |
| `arr.find(x)` | index of `x`, or `-1` |
| `arr.count(x)` | how many times `x` appears |
| `arr.sort()` | sorts **in place** |
| `arr.reverse()` | reverses **in place** |
| `arr.slice(a, b)` | new array from index `a` up to (not including) `b` |
| `arr.duplicate()` | a shallow copy |
| `arr.pop_back()` | removes and returns the last item |
| `arr.is_empty()` | `true` when size is 0 |

"In place" means the method changes the original and returns nothing.

```gdscript
var a = [3, 1, 2]
var b = a.duplicate()
b.sort()
print(a, b)   # [3, 1, 2][1, 2, 3]
```

### Your task

- `without(arr, value)` returns a **new** array with every copy of `value` removed. The original must not change.
- `top_three(scores)` returns a **new** array of the three highest scores, highest first. The original must not change. If there are fewer than 3, return them all, sorted highest first.
--- starter
extends Node

func _ready():
    print(without([1, 2, 1, 3], 1))
    print(top_three([50, 80, 20, 99, 75]))

func without(arr, value):
    return arr

func top_three(scores):
    return scores
--- solution
extends Node

func _ready():
    print(without([1, 2, 1, 3], 1))
    print(top_three([50, 80, 20, 99, 75]))

func without(arr, value):
    var out = []
    for x in arr:
        if x != value:
            out.append(x)
    return out

func top_three(scores):
    var sorted = scores.duplicate()
    sorted.sort()
    sorted.reverse()
    return sorted.slice(0, 3)
--- checks
expect: without([1, 2, 1, 3], 1) => [2, 3]
expect: without(["a"], "b") => ["a"]
run: var a = [1, 1, 2]; without(a, 1); return a => [1, 1, 2]
expect: top_three([50, 80, 20, 99, 75]) => [99, 80, 75]
expect: top_three([5, 9]) => [9, 5]
run: var s = [3, 1, 2]; top_three(s); return s => [3, 1, 2]
--- hints
- For `without`, build a fresh `out = []` and `append` the elements you keep.
- For `top_three`, `duplicate()` first, then `sort()`, `reverse()` and `slice(0, 3)`.

=== u4-dicts | Dictionaries | 2
--- body
### Looking things up by key

A **Dictionary** maps **keys** to **values**:

```gdscript
var stats = {"hp": 30, "atk": 7, "name": "Slime"}
print(stats["hp"])       # 30
stats["hp"] -= 5         # update
stats["def"] = 2         # add a new key
print(stats.has("spd"))  # false
```

Reading a key that doesn't exist is an error, so use `.get(key, default)` when it might be missing:

```gdscript
print(stats.get("spd", 0))   # 0
```

For string keys you can also use dot syntax, `stats.hp`, or the Lua-style literal `{hp = 30, atk = 7}`.

| Method | Does |
|---|---|
| `d.size()` | number of keys |
| `d.keys()` / `d.values()` | arrays of keys / values |
| `d.erase(key)` | removes a key |
| `d.has(key)` | does the key exist? |

### Your task

The inventory is a dictionary of `item name -> quantity`.

- `add_item(inv, item, qty)` adds `qty` of `item` (the key may not exist yet) and returns `inv`.
- `use_item(inv, item)` removes one of `item` and returns `true`. If there are none, return `false`. When a quantity reaches 0, **erase** the key entirely.
--- starter
extends Node

func _ready():
    var inv = {"potion": 1}
    add_item(inv, "arrow", 20)
    use_item(inv, "potion")
    print(inv)

func add_item(inv, item, qty):
    return inv

func use_item(inv, item):
    return false
--- solution
extends Node

func _ready():
    var inv = {"potion": 1}
    add_item(inv, "arrow", 20)
    use_item(inv, "potion")
    print(inv)

func add_item(inv, item, qty):
    inv[item] = inv.get(item, 0) + qty
    return inv

func use_item(inv, item):
    if inv.get(item, 0) <= 0:
        return false
    inv[item] -= 1
    if inv[item] == 0:
        inv.erase(item)
    return true
--- checks
expect: add_item({}, "arrow", 20) => {"arrow": 20}
expect: add_item({"arrow": 5}, "arrow", 20) => {"arrow": 25}
run: var inv = {"potion": 2}; var ok = use_item(inv, "potion"); return [ok, inv] => [true, {"potion": 1}]
run: var inv = {"potion": 1}; use_item(inv, "potion"); return inv => {}
run: var inv = {}; return use_item(inv, "potion") => false
--- hints
- `inv.get(item, 0)` gives 0 for missing items, so `inv[item] = inv.get(item, 0) + qty` works either way.
- In `use_item`, after subtracting check `if inv[item] == 0: inv.erase(item)`.

=== u4-dict-loops | Counting with dictionaries | 2
--- body
### Looping over a dictionary

A `for` loop over a dictionary visits its **keys**, in insertion order:

```gdscript
var prices = {"sword": 50, "shield": 30}
for item in prices:
    print(item, " costs ", prices[item])
```

### The counting pattern

Dictionaries are perfect for counting how many times something appears:

```gdscript
var counts = {}
for drop in ["gem", "coin", "coin"]:
    counts[drop] = counts.get(drop, 0) + 1
print(counts)   # { "gem": 1, "coin": 2 }
```

### Your task

- `word_counts(text)` returns a dictionary counting each word in `text`. Words are separated by single spaces (`text.split(" ")` gives you an array of them). Ignore case: count `"The"` and `"the"` as the same word (`.to_lower()`).
- `most_common(counts)` takes a dictionary like the one above and returns the key with the highest count. If there's a tie, return the one that comes first.
--- starter
extends Node

func _ready():
    var c = word_counts("the cat saw the other cat and The dog")
    print(c)
    print(most_common(c))

func word_counts(text):
    return {}

func most_common(counts):
    return ""
--- solution
extends Node

func _ready():
    var c = word_counts("the cat saw the other cat and The dog")
    print(c)
    print(most_common(c))

func word_counts(text):
    var counts = {}
    for word in text.to_lower().split(" "):
        counts[word] = counts.get(word, 0) + 1
    return counts

func most_common(counts):
    var best = ""
    var best_count = -1
    for key in counts:
        if counts[key] > best_count:
            best = key
            best_count = counts[key]
    return best
--- checks
expect: word_counts("a b a") => {"a": 2, "b": 1}
expect: word_counts("Hi hi HI") => {"hi": 3}
expect: most_common({"x": 1, "y": 3, "z": 3}) => "y"
expect: most_common(word_counts("the cat saw the other cat and The dog")) => "the"
--- hints
- `text.to_lower().split(" ")` gives you an array of lowercase words.
- In `most_common`, track both the best key and its count while looping over the keys.

=== u4-lambdas | Lambdas: map, filter, reduce | 3
--- body
### Functions as values

A **lambda** is a function without a name that you can store in a variable or pass to another function:

```gdscript
var double = func(x): return x * 2
print(double.call(5))    # 10
```

You call a lambda with `.call(...)`, not with plain `()`.

Arrays have methods that take a lambda and apply it for you:

| Method | Returns |
|---|---|
| `arr.map(f)` | new array of `f(x)` for every `x` |
| `arr.filter(f)` | new array of the `x` where `f(x)` is true |
| `arr.reduce(f, start)` | combines everything into one value |
| `arr.any(f)` / `arr.all(f)` | `true` if some / every `f(x)` is true |

```gdscript
var nums = [1, 2, 3, 4]
print(nums.map(func(n): return n * n))          # [1, 4, 9, 16]
print(nums.filter(func(n): return n % 2 == 0))  # [2, 4]
print(nums.reduce(func(acc, n): return acc + n, 0))  # 10
```

Lambdas can use variables from the surrounding code. They capture a *copy* of the value at the moment the lambda is created.

### Your task

Each function should be a **one-liner** using `map`, `filter` or `reduce`:

- `with_tax(prices)` returns every price multiplied by `1.25`.
- `alive(enemies)` keeps only the enemy dictionaries whose `"hp"` is greater than 0.
- `total_hp(enemies)` adds up all `"hp"` values (start the reduce at `0`).
--- starter
extends Node

func _ready():
    var enemies = [{"name": "bat", "hp": 0}, {"name": "orc", "hp": 12}, {"name": "imp", "hp": 3}]
    print(with_tax([10, 20]))
    print(alive(enemies))
    print(total_hp(enemies))

func with_tax(prices):
    return prices

func alive(enemies):
    return enemies

func total_hp(enemies):
    return 0
--- solution
extends Node

func _ready():
    var enemies = [{"name": "bat", "hp": 0}, {"name": "orc", "hp": 12}, {"name": "imp", "hp": 3}]
    print(with_tax([10, 20]))
    print(alive(enemies))
    print(total_hp(enemies))

func with_tax(prices):
    return prices.map(func(p): return p * 1.25)

func alive(enemies):
    return enemies.filter(func(e): return e["hp"] > 0)

func total_hp(enemies):
    return enemies.reduce(func(acc, e): return acc + e["hp"], 0)
--- checks
expect: with_tax([10, 20]) => [12.5, 25.0]
expect: alive([{"hp": 0}, {"hp": 12}, {"hp": 3}]) => [{"hp": 12}, {"hp": 3}]
expect: alive([]) => []
expect: total_hp([{"hp": 0}, {"hp": 12}, {"hp": 3}]) => 15
expect: total_hp([]) => 0
source: \.map\( => Use map() in with_tax.
source: \.filter\( => Use filter() in alive.
source: \.reduce\( => Use reduce() in total_hp.
--- hints
- `prices.map(func(p): return p * 1.25)`
- In the lambdas, each enemy is a dictionary, so read its hp with `e["hp"]`.

=== u4-loot | Challenge: Loot merger | 4 | challenge
--- body
### Combine two bags

After a co-op dungeon, two players pool their loot. Each bag is a dictionary `item -> quantity`.

1. `merge_bags(a, b)` returns a **new** dictionary with the combined quantities. Neither input may change.
2. `rarest(bag)` returns an **array** of the item names with the **lowest** quantity, sorted alphabetically (there may be ties). An empty bag gives `[]`.
3. `shopping_list(bag, recipe)`: `recipe` is a dictionary of required quantities. Return a dictionary of only the items you are **missing**, and how many more you need. For example, if the recipe needs 3 wood and you have 1, the result includes `"wood": 2`.
--- starter
extends Node

func _ready():
    var a = {"wood": 3, "gem": 1}
    var b = {"wood": 2, "iron": 1}
    print(merge_bags(a, b))
    print(rarest({"wood": 5, "gem": 1, "iron": 1}))
    print(shopping_list({"wood": 1}, {"wood": 3, "iron": 2}))

func merge_bags(a, b):
    return {}

func rarest(bag):
    return []

func shopping_list(bag, recipe):
    return {}
--- solution
extends Node

func _ready():
    var a = {"wood": 3, "gem": 1}
    var b = {"wood": 2, "iron": 1}
    print(merge_bags(a, b))
    print(rarest({"wood": 5, "gem": 1, "iron": 1}))
    print(shopping_list({"wood": 1}, {"wood": 3, "iron": 2}))

func merge_bags(a, b):
    var out = a.duplicate()
    for item in b:
        out[item] = out.get(item, 0) + b[item]
    return out

func rarest(bag):
    if bag.is_empty():
        return []
    var lowest = bag.values().min()
    var names = []
    for item in bag:
        if bag[item] == lowest:
            names.append(item)
    names.sort()
    return names

func shopping_list(bag, recipe):
    var need = {}
    for item in recipe:
        var missing = recipe[item] - bag.get(item, 0)
        if missing > 0:
            need[item] = missing
    return need
--- checks
expect: merge_bags({"wood": 3, "gem": 1}, {"wood": 2, "iron": 1}) => {"wood": 5, "gem": 1, "iron": 1}
run: var a = {"x": 1}; var b = {"x": 2}; merge_bags(a, b); return [a, b] => [{"x": 1}, {"x": 2}]
expect: rarest({"wood": 5, "iron": 1, "gem": 1}) => ["gem", "iron"]
expect: rarest({}) => []
expect: shopping_list({"wood": 1}, {"wood": 3, "iron": 2}) => {"wood": 2, "iron": 2}
expect: shopping_list({"wood": 9}, {"wood": 3}) => {}
--- hints
- `a.duplicate()` gives you a new dictionary to add `b` into.
- `bag.values().min()` finds the lowest quantity. Then collect every key with that quantity.
- For the shopping list, `missing = recipe[item] - bag.get(item, 0)`, and keep it only if it's positive.
