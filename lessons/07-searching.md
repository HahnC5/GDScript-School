# Complexity and searching
@id u7
@blurb Big-O by experiment, linear and binary search, trading memory for speed.

Two programs can give the same answer while one takes a millisecond and the other takes a minute. This unit teaches you to **measure** and **reason about** how code scales.

=== u7-big-o | Counting steps (Big-O) | 2
--- body
### How does it grow?

We describe speed by how the work grows as the input size `n` grows:

| Name | Grows like | Example |
|---|---|---|
| O(1) | constant | reading `arr[5]`, a formula |
| O(log n) | barely grows | binary search |
| O(n) | in step with n | one loop over the array |
| O(n log n) | a bit faster than n | good sorting |
| O(n²) | n times n | a loop inside a loop |

Constants don't matter in Big-O: two separate loops over `n` is still O(n). What matters is **nesting**.

```gdscript
# O(n²): every pair (i, j) with i < j
for i in range(n):
    for j in range(i + 1, n):
        pairs += 1
```

For `n = 1000` that inner line runs about 500,000 times!

### Steps in this playground

The interpreter counts every statement it runs. Some checks below have a **step limit**, and you'll see how many steps you used.

### Your task

`count_pairs_slow(n)` already counts the pairs with nested loops. Write `count_pairs_fast(n)` that returns the **same number in O(1)**, with a formula and no loops.

> Each of the `n` items pairs with the `n - 1` others, but that counts every pair twice.
--- starter
extends Node

func _ready():
    print(count_pairs_slow(10), " ", count_pairs_fast(10))

func count_pairs_slow(n: int) -> int:
    var pairs := 0
    for i in range(n):
        for j in range(i + 1, n):
            pairs += 1
    return pairs

func count_pairs_fast(n: int) -> int:
    return count_pairs_slow(n)
--- solution
extends Node

func _ready():
    print(count_pairs_slow(10), " ", count_pairs_fast(10))

func count_pairs_slow(n: int) -> int:
    var pairs := 0
    for i in range(n):
        for j in range(i + 1, n):
            pairs += 1
    return pairs

func count_pairs_fast(n: int) -> int:
    return n * (n - 1) / 2
--- checks
expect: count_pairs_fast(10) => 45
expect: count_pairs_fast(1) => 0
expect: count_pairs_fast(0) => 0
expect: count_pairs_fast(100000) => 4999950000 within 50
--- hints
- n items, each paired with n - 1 others: `n * (n - 1)`.
- Every pair was counted twice (A-B and B-A), so divide by 2.

=== u7-linear-search | Linear search | 1 | viz
--- body
### Look at everything

The simplest search checks each element in turn until it finds the target:

```gdscript
func linear_search(arr, target):
    for i in range(arr.size()):
        if arr[i] == target:
            return i
    return -1
```

In the worst case (the target is last or missing) it looks at **every** element: **O(n)**. It works on any array, sorted or not.

### Watching an algorithm

Call `viz_watch(arr)` to have this playground record every read and write to that array. After **Run**, open the **Visualizer** tab and step through it. Reads glow yellow, and writes flash.

> `viz_watch` is a playground helper. It doesn't exist in real Godot, so remove it from code you copy into a project.

### Your task

Write `linear_search(arr, target)` that returns the index of the **first** match, or `-1`. Don't use `.find()` or `.has()`. Then write `find_all(arr, target)` that returns an array of **every** index where `target` appears.
--- starter
extends Node

func _ready():
    var loot = [4, 8, 15, 16, 23, 42, 15]
    viz_watch(loot)
    print(linear_search(loot, 23))
    print(find_all(loot, 15))

func linear_search(arr, target):
    return -1

func find_all(arr, target):
    return []
--- solution
extends Node

func _ready():
    var loot = [4, 8, 15, 16, 23, 42, 15]
    viz_watch(loot)
    print(linear_search(loot, 23))
    print(find_all(loot, 15))

func linear_search(arr, target):
    for i in range(arr.size()):
        if arr[i] == target:
            return i
    return -1

func find_all(arr, target):
    var hits = []
    for i in range(arr.size()):
        if arr[i] == target:
            hits.append(i)
    return hits
--- checks
expect: linear_search([4, 8, 15, 16, 23, 42], 23) => 4
expect: linear_search([4, 8, 15], 99) => -1
expect: linear_search([7, 7], 7) => 0
expect: find_all([4, 8, 15, 16, 23, 42, 15], 15) => [2, 6]
expect: find_all([], 1) => []
nosource: \.(find|has)\( => Write the loop yourself instead of .find() or .has().
--- hints
- Loop over `range(arr.size())` so you have the index.
- Return as soon as you find a match. After the loop, return `-1`.

=== u7-binary-search | Binary search | 3 | viz
--- body
### Halving the problem

If the array is **sorted**, you can do much better than checking everything. Look at the middle element:

- if it's the target, you're done
- if it's **smaller** than the target, the target can only be in the **right** half
- otherwise, it can only be in the **left** half

Each step throws away half of what's left. A million elements need at most **20** steps, because 2²⁰ ≈ 1,000,000. That's **O(log n)**.

```gdscript
var lo := 0
var hi := arr.size() - 1
while lo <= hi:
    var mid := (lo + hi) / 2    # integer division
    ...
```

The classic bugs are off-by-one errors: `<` vs `<=`, and `mid` vs `mid + 1`. When `arr[mid] < target`, set `lo = mid + 1`. When it's larger, set `hi = mid - 1`.

### Your task

Write `binary_search(arr, target)` returning the index of `target`, or `-1`. The last check searches a sorted array of **100,000** numbers with a tight step limit, so a linear search won't pass.
--- starter
extends Node

func _ready():
    var arr = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]
    viz_watch(arr)
    print(binary_search(arr, 23))

func binary_search(arr, target):
    return -1
--- solution
extends Node

func _ready():
    var arr = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]
    viz_watch(arr)
    print(binary_search(arr, 23))

func binary_search(arr, target):
    var lo := 0
    var hi: int = arr.size() - 1
    while lo <= hi:
        var mid := (lo + hi) / 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
--- checks
expect: binary_search([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37], 23) => 8
expect: binary_search([2, 3, 5, 7, 11], 2) => 0
expect: binary_search([2, 3, 5, 7, 11], 11) => 4
expect: binary_search([2, 3, 5, 7, 11], 6) => -1
expect: binary_search([], 6) => -1
expect: binary_search(range(0, 200000, 2), 123456) => 61728 within 400
nosource: \.(find|has|bsearch)\( => Implement the halving yourself.
--- hints
- Keep two bounds, `lo` and `hi`, and loop `while lo <= hi:`.
- `var mid := (lo + hi) / 2`. Compare `arr[mid]` to the target and move `lo` or `hi` past `mid`.

=== u7-two-sum | Trading memory for speed | 3
--- body
### The two-sum problem

Given an array of numbers and a `target`, find two **different** positions whose values add up to `target`.

The obvious solution checks every pair. That's O(n²):

```gdscript
for i in range(n):
    for j in range(i + 1, n):
        if nums[i] + nums[j] == target:
            return [i, j]
```

### Remember what you've seen

Walk through the array once. For each number `x`, the partner you need is `target - x`. If you've **already seen** that partner, you're done. A **dictionary** from value to index answers "have I seen it?" instantly:

```gdscript
var seen = {}   # value -> index
```

That's **O(n)**: one pass, with constant-time lookups. It spends some extra memory to save a lot of time, which is one of the most important trade-offs in programming.

### Your task

Write `two_sum(nums, target)` returning `[i, j]` with `i < j` and `nums[i] + nums[j] == target`, or `[]` if there's no such pair. When several pairs work, return the one whose `j` is **smallest** (the first one completed in a left-to-right scan). The last check uses 20,000 numbers, so O(n²) is far too slow.
--- starter
extends Node

func _ready():
    print(two_sum([3, 9, 4, 7, 11], 11))

func two_sum(nums, target):
    for i in range(nums.size()):
        for j in range(i + 1, nums.size()):
            if nums[i] + nums[j] == target:
                return [i, j]
    return []
--- solution
extends Node

func _ready():
    print(two_sum([3, 9, 4, 7, 11], 11))

func two_sum(nums, target):
    var seen = {}
    for j in range(nums.size()):
        var need = target - nums[j]
        if seen.has(need):
            return [seen[need], j]
        if not seen.has(nums[j]):
            seen[nums[j]] = j
    return []
--- checks
expect: two_sum([3, 9, 4, 7, 11], 11) => [2, 3]
expect: two_sum([5, 5], 10) => [0, 1]
expect: two_sum([1, 2, 3], 100) => []
expect: two_sum([2, 7, 11, 15, 2], 4) => [0, 4]
expect: two_sum(range(20000), 39997) => [19998, 19999] within 300000
--- hints
- For each index `j`, compute `need = target - nums[j]`.
- If `seen` has `need`, return `[seen[need], j]`. Otherwise record `seen[nums[j]] = j`.

=== u7-missing | Challenge: The missing number | 3 | challenge
--- body
### One number went missing

An array holds every integer from `0` to `n` **exactly once, except one**, in random order. So it has `n` elements. Find the missing one.

- A loop inside a loop is O(n²).
- Sorting first is O(n log n).
- There's an **O(n) time, O(1) memory** answer hiding in the very first lesson of this unit.

Write `missing_number(arr)`. The last check uses 50,000 numbers with a tight step limit.
--- starter
extends Node

func _ready():
    print(missing_number([3, 0, 1]))

func missing_number(arr):
    for candidate in range(arr.size() + 1):
        if not arr.has(candidate):
            return candidate
    return -1
--- solution
extends Node

func _ready():
    print(missing_number([3, 0, 1]))

func missing_number(arr):
    var n = arr.size()
    var expected = n * (n + 1) / 2
    var total = 0
    for x in arr:
        total += x
    return expected - total
--- checks
expect: missing_number([3, 0, 1]) => 2
expect: missing_number([0]) => 1
expect: missing_number([1]) => 0
expect: missing_number([9, 6, 4, 2, 3, 5, 7, 0, 1]) => 8
expect: missing_number(range(50000).filter(func(x): return x != 31337)) => 31337 within 300000
--- hints
- The sum of `0..n` is `n * (n + 1) / 2`.
- Subtract the actual sum of the array from that, and you're left with the missing number.
