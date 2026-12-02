# Sorting
@id u8
@blurb Bubble, selection, insertion, merge and quick sort, and when to use sort_custom.

Sorting is the classic training ground for algorithmic thinking. You'll implement five algorithms, **watch** them in the Visualizer, and measure the difference between O(n²) and O(n log n).

=== u8-bubble | Bubble sort | 2 | viz
--- body
### Bubbling up

Walk through the array comparing **neighbors**. Whenever a pair is in the wrong order, swap them. After one full pass, the largest value has "bubbled" to the end. Repeat until a pass makes **no swaps**.

Swapping two elements:

```gdscript
var tmp = arr[i]
arr[i] = arr[i + 1]
arr[i + 1] = tmp
```

Bubble sort is O(n²) in general. With the "stop when nothing swapped" trick, though, it's O(n) on an **already sorted** array.

### Your task

Write `bubble_sort(arr)` that sorts the array **in place** (ascending) and returns it. Don't use `sort()`.

The last check sorts an already sorted array of 2,000 numbers with a step limit, so stop early when a pass makes no swaps.

Run it, then open the **Visualizer** tab and press play.
--- starter
extends Node

func _ready():
    var arr = [5, 1, 4, 2, 8, 7, 3, 6]
    viz_watch(arr)
    bubble_sort(arr)
    print(arr)

func bubble_sort(arr):
    return arr
--- solution
extends Node

func _ready():
    var arr = [5, 1, 4, 2, 8, 7, 3, 6]
    viz_watch(arr)
    bubble_sort(arr)
    print(arr)

func bubble_sort(arr):
    var n = arr.size()
    var swapped = true
    while swapped:
        swapped = false
        for i in range(n - 1):
            if arr[i] > arr[i + 1]:
                var tmp = arr[i]
                arr[i] = arr[i + 1]
                arr[i + 1] = tmp
                swapped = true
        n -= 1
    return arr
--- checks
expect: bubble_sort([5, 1, 4, 2, 8]) => [1, 2, 4, 5, 8]
expect: bubble_sort([]) => []
expect: bubble_sort([3, 3, 1]) => [1, 3, 3]
run: var a = [3, 1, 2]; bubble_sort(a); return a => [1, 2, 3]
expect: bubble_sort(range(2000)) == range(2000) => true within 8000
nosource: \.sort(_custom)?\( => Implement the sorting yourself, without sort().
--- hints
- Use a `swapped` flag. Set it to `false` at the start of each pass and to `true` whenever you swap.
- Keep doing passes `while swapped`.
- Each pass only needs to go up to `n - 1`, and `n` can shrink by one after every pass.

=== u8-selection | Selection sort | 2 | viz
--- body
### Select the smallest

Selection sort builds the sorted result from the left:

1. Find the **smallest** element in the unsorted part.
2. Swap it into the first unsorted position.
3. The sorted part has grown by one. Repeat.

```
[5, 1, 4, 2]   smallest is 1 -> swap with index 0
[1, 5, 4, 2]   smallest of [5, 4, 2] is 2 -> swap with index 1
[1, 2, 4, 5]   ...
```

It always does about n²/2 comparisons, even on sorted input. But it makes **at most n - 1 swaps**, which matters when writing is expensive (think: moving heavy objects around).

GDScript has no tuple assignment like `a, b = b, a`, so swap with a `tmp` variable.

### Your task

Write `selection_sort(arr)` that sorts **in place** and returns the **number of swaps** it made. Only swap when the smallest element isn't already in place.

`selection_sort([5, 1, 4, 2])` makes 2 swaps and leaves the array as `[1, 2, 4, 5]`.
--- starter
extends Node

func _ready():
    var arr = [29, 10, 14, 37, 13, 5, 41, 22]
    viz_watch(arr)
    var swaps = selection_sort(arr)
    print(arr, " in ", swaps, " swaps")

func selection_sort(arr):
    return 0
--- solution
extends Node

func _ready():
    var arr = [29, 10, 14, 37, 13, 5, 41, 22]
    viz_watch(arr)
    var swaps = selection_sort(arr)
    print(arr, " in ", swaps, " swaps")

func selection_sort(arr):
    var swaps := 0
    for i in range(arr.size()):
        var smallest = i
        for j in range(i + 1, arr.size()):
            if arr[j] < arr[smallest]:
                smallest = j
        if smallest != i:
            var tmp = arr[i]
            arr[i] = arr[smallest]
            arr[smallest] = tmp
            swaps += 1
    return swaps
--- checks
run: var a = [5, 1, 4, 2]; var s = selection_sort(a); return [a, s] => [[1, 2, 4, 5], 2]
run: var a = [1, 2, 3]; var s = selection_sort(a); return [a, s] => [[1, 2, 3], 0]
run: var a = [3, 2, 1]; var s = selection_sort(a); return [a, s] => [[1, 2, 3], 1]
run: var a = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]; selection_sort(a); return a => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
nosource: \.(sort|min|max)(_custom)?\( => Find the smallest element yourself.
--- hints
- The outer loop goes over every position `i`. The inner loop scans `j` from `i + 1` to the end, tracking the index of the smallest value.
- Swap only `if smallest != i`, and count it.

=== u8-insertion | Insertion sort | 3 | viz
--- body
### Like sorting cards in your hand

Take the elements one at a time and **insert** each into its correct place among the already sorted ones on the left, shifting bigger elements one step right to make room:

```gdscript
for i in range(1, arr.size()):
    var key = arr[i]
    var j = i - 1
    while j >= 0 and arr[j] > key:
        arr[j + 1] = arr[j]     # shift right
        j -= 1
    arr[j + 1] = key
```

Insertion sort is O(n²) in the worst case, but it's **excellent on nearly sorted data** (close to O(n)), and it's fast for tiny arrays. Real-world sorts switch to insertion sort for small chunks.

### Your task

1. Write `insertion_sort(arr)` that sorts in place and returns `arr`.
2. Write `insert_sorted(arr, value)` that inserts one `value` into an **already sorted** array, keeping it sorted, and returns `arr`. This is what you'd use to keep a leaderboard sorted as scores come in. Don't call `sort()`.

The step-limited check sorts 3,000 numbers that are already in order. Insertion sort should fly through it.
--- starter
extends Node

func _ready():
    var arr = [12, 11, 13, 5, 6, 3, 9]
    viz_watch(arr)
    insertion_sort(arr)
    print(arr)
    print(insert_sorted([1, 4, 9], 5))

func insertion_sort(arr):
    return arr

func insert_sorted(arr, value):
    arr.append(value)
    return arr
--- solution
extends Node

func _ready():
    var arr = [12, 11, 13, 5, 6, 3, 9]
    viz_watch(arr)
    insertion_sort(arr)
    print(arr)
    print(insert_sorted([1, 4, 9], 5))

func insertion_sort(arr):
    for i in range(1, arr.size()):
        var key = arr[i]
        var j = i - 1
        while j >= 0 and arr[j] > key:
            arr[j + 1] = arr[j]
            j -= 1
        arr[j + 1] = key
    return arr

func insert_sorted(arr, value):
    arr.append(value)
    var j = arr.size() - 2
    while j >= 0 and arr[j] > value:
        arr[j + 1] = arr[j]
        j -= 1
    arr[j + 1] = value
    return arr
--- checks
expect: insertion_sort([12, 11, 13, 5, 6]) => [5, 6, 11, 12, 13]
expect: insertion_sort([2, 1]) => [1, 2]
run: var a = [3, 1, 2]; insertion_sort(a); return a => [1, 2, 3]
expect: insertion_sort(range(3000)) == range(3000) => true within 20000
expect: insert_sorted([1, 4, 9], 5) => [1, 4, 5, 9]
expect: insert_sorted([1, 4, 9], 0) => [0, 1, 4, 9]
expect: insert_sorted([], 7) => [7]
nosource: \.sort(_custom)?\( => Don't use sort().
--- hints
- Copy the loop from the lesson, and make sure the `while` checks `j >= 0` first.
- `insert_sorted` is a single step of insertion sort: append the value, then shift it left past bigger elements.

=== u8-merge | Merge sort | 3 | viz
--- body
### Divide and conquer

Merge sort is the first **O(n log n)** algorithm here, and it's recursive:

1. **Split** the array in half.
2. **Sort** each half (recursively!). An array of 0 or 1 elements is already sorted.
3. **Merge** the two sorted halves into one sorted array.

The magic is in step 3. Merging two *sorted* arrays is easy and O(n): repeatedly take the smaller of the two front elements.

```
merge([1, 4, 7], [2, 3, 9])
  1 < 2 -> take 1     [1]
  4 > 2 -> take 2     [1, 2]
  4 > 3 -> take 3     [1, 2, 3]
  ... -> [1, 2, 3, 4, 7, 9]
```

There are `log n` levels of splitting, and each level does O(n) merging work, so the total is O(n log n). For 2,000 elements that's roughly 22,000 operations instead of 4,000,000.

### Your task

- `merge(a, b)` merges two **sorted** arrays into a new sorted array.
- `merge_sort(arr)` returns a **new** sorted array (the input can be left alone).

`arr.slice(0, mid)` and `arr.slice(mid)` give you the two halves. The last check sorts 2,000 numbers in reverse order with a step limit that O(n²) can't meet.
--- starter
extends Node

func _ready():
    print(merge([1, 4, 7], [2, 3, 9]))
    print(merge_sort([38, 27, 43, 3, 9, 82, 10]))

func merge(a, b):
    return a + b

func merge_sort(arr):
    return arr
--- solution
extends Node

func _ready():
    print(merge([1, 4, 7], [2, 3, 9]))
    print(merge_sort([38, 27, 43, 3, 9, 82, 10]))

func merge(a, b):
    var out = []
    var i := 0
    var j := 0
    while i < a.size() and j < b.size():
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    while i < a.size():
        out.append(a[i])
        i += 1
    while j < b.size():
        out.append(b[j])
        j += 1
    return out

func merge_sort(arr):
    if arr.size() <= 1:
        return arr
    var mid = arr.size() / 2
    return merge(merge_sort(arr.slice(0, mid)), merge_sort(arr.slice(mid)))
--- checks
expect: merge([1, 4, 7], [2, 3, 9]) => [1, 2, 3, 4, 7, 9]
expect: merge([], [5]) => [5]
expect: merge([1, 1], [1]) => [1, 1, 1]
expect: merge_sort([38, 27, 43, 3, 9, 82, 10]) => [3, 9, 10, 27, 38, 43, 82]
expect: merge_sort([]) => []
expect: merge_sort(range(2000, 0, -1)) == range(1, 2001) => true within 260000
nosource: \.sort(_custom)?\( => Don't use sort().
--- hints
- In `merge`, walk two indexes `i` and `j`. Append the smaller front element and advance that index. Then append whatever is left in either array.
- Base case: arrays of size 0 or 1 are returned as is.
- `merge(merge_sort(left_half), merge_sort(right_half))`

=== u8-quick | Quicksort | 4 | viz
--- body
### Partition around a pivot

Quicksort is also divide and conquer, but it does the hard work **before** recursing, and it sorts **in place**:

1. Pick a **pivot**. We'll use the last element.
2. **Partition**: rearrange the range so everything smaller than the pivot comes before it and everything larger after it. The pivot is now in its final position.
3. Recursively quicksort the left part and the right part.

The **Lomuto** partition scheme:

```gdscript
func partition(arr, lo, hi):
    var pivot = arr[hi]
    var i = lo                 # next slot for a "small" element
    for j in range(lo, hi):
        if arr[j] < pivot:
            swap(arr, i, j)
            i += 1
    swap(arr, i, hi)           # put the pivot between the halves
    return i
```

On average quicksort is O(n log n), and in practice it's often the fastest sort. But with a bad pivot (for example, always the largest element on already sorted input) it degrades to O(n²). Real implementations pick pivots more cleverly.

### Your task

Write these, all working **in place**:

- `swap(arr, i, j)`
- `partition(arr, lo, hi)`, which returns the pivot's final index
- `sort_range(arr, lo, hi)`, which quicksorts just the part from `lo` to `hi` (inclusive). It does nothing when `lo >= hi`.
- `quick_sort(arr)`, which calls `sort_range` on the whole array and returns `arr`

> Why a separate `sort_range`? It's tempting to write `quick_sort(arr, lo = 0, hi = -1)` and treat `-1` as "the end". But the recursive call `quick_sort(arr, lo, p - 1)` passes `-1` whenever `p` is 0, and then the function sorts the whole array again, forever.
--- starter
extends Node

func _ready():
    var arr = [10, 80, 30, 90, 40, 50, 70]
    viz_watch(arr)
    quick_sort(arr)
    print(arr)

func swap(arr, i, j):
    pass

func partition(arr, lo, hi):
    return lo

func sort_range(arr, lo, hi):
    pass

func quick_sort(arr):
    return arr
--- solution
extends Node

func _ready():
    var arr = [10, 80, 30, 90, 40, 50, 70]
    viz_watch(arr)
    quick_sort(arr)
    print(arr)

func swap(arr, i, j):
    var tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp

func partition(arr, lo, hi):
    var pivot = arr[hi]
    var i = lo
    for j in range(lo, hi):
        if arr[j] < pivot:
            swap(arr, i, j)
            i += 1
    swap(arr, i, hi)
    return i

func sort_range(arr, lo, hi):
    if lo >= hi:
        return
    var p = partition(arr, lo, hi)
    sort_range(arr, lo, p - 1)
    sort_range(arr, p + 1, hi)

func quick_sort(arr):
    sort_range(arr, 0, arr.size() - 1)
    return arr
--- checks
run: var a = [1, 2, 3]; swap(a, 0, 2); return a => [3, 2, 1]
run: var a = [7, 2, 9, 4, 5]; var p = partition(a, 0, 4); return [p, a[p]] => [2, 5]
run: var a = [7, 2, 9, 4, 5]; var p = partition(a, 0, 4); return a.slice(0, p).all(func(x): return x < 5) and a.slice(p + 1).all(func(x): return x > 5) => true
run: var a = [5, 4, 3, 2, 1]; sort_range(a, 1, 3); return a => [5, 2, 3, 4, 1]
expect: quick_sort([10, 80, 30, 90, 40, 50, 70]) => [10, 30, 40, 50, 70, 80, 90]
expect: quick_sort([]) => []
expect: quick_sort([2, 2, 1, 1]) => [1, 1, 2, 2]
run: var a = range(2000); a.shuffle(); quick_sort(a); return a == range(2000) => true within 300000
nosource: \.sort(_custom)?\( => Don't use sort().
--- hints
- `swap` is three lines with a `tmp` variable.
- Copy `partition` from the lesson. Its loop runs `j` from `lo` up to (not including) `hi`.
- `sort_range` returns early when `lo >= hi`. Otherwise it partitions and recurses on `(lo, p - 1)` and `(p + 1, hi)`.
- `quick_sort(arr)` is just `sort_range(arr, 0, arr.size() - 1)` followed by `return arr`.

=== u8-custom | Challenge: Leaderboards with sort_custom | 3 | challenge
--- body
### Sorting real data

In real projects you rarely write a sorting algorithm. You call `sort()` or `sort_custom()` and focus on **what order** you want. `sort_custom` takes a function `(a, b)` that returns `true` when `a` should come **before** `b`:

```gdscript
var words = ["pear", "fig", "banana"]
words.sort_custom(func(a, b): return a.length() < b.length())
# ["fig", "pear", "banana"]
```

Tie-breaking uses a second rule when the first one says "equal":

```gdscript
func(a, b):
    if a.level != b.level:
        return a.level > b.level     # higher level first
    return a.name < b.name           # then alphabetical
```

### Your task

Each entry is a dictionary like `{"name": "Ada", "score": 120, "time": 30.5}`.

1. `leaderboard(entries)` sorts in place: **highest score first**, ties broken by **lowest time**, then by **name** alphabetically. Return the array.
2. `podium(entries)` returns just the **names** of the top 3 (or fewer) as an array, without changing the input.
--- starter
extends Node

func _ready():
    var runs = [
        {"name": "Cy", "score": 90, "time": 41.0},
        {"name": "Ada", "score": 120, "time": 30.5},
        {"name": "Bo", "score": 120, "time": 28.0},
        {"name": "Di", "score": 90, "time": 41.0},
    ]
    print(podium(runs))

func leaderboard(entries):
    return entries

func podium(entries):
    return []
--- solution
extends Node

func _ready():
    var runs = [
        {"name": "Cy", "score": 90, "time": 41.0},
        {"name": "Ada", "score": 120, "time": 30.5},
        {"name": "Bo", "score": 120, "time": 28.0},
        {"name": "Di", "score": 90, "time": 41.0},
    ]
    print(podium(runs))

func compare(a, b):
    if a["score"] != b["score"]:
        return a["score"] > b["score"]
    if a["time"] != b["time"]:
        return a["time"] < b["time"]
    return a["name"] < b["name"]

func leaderboard(entries):
    entries.sort_custom(compare)
    return entries

func podium(entries):
    var copy = entries.duplicate()
    leaderboard(copy)
    return copy.slice(0, 3).map(func(e): return e["name"])
--- checks
expect: podium([{"name": "Cy", "score": 90, "time": 41.0}, {"name": "Ada", "score": 120, "time": 30.5}, {"name": "Bo", "score": 120, "time": 28.0}, {"name": "Di", "score": 90, "time": 41.0}]) => ["Bo", "Ada", "Cy"]
expect: podium([{"name": "Z", "score": 1, "time": 1.0}]) => ["Z"]
run: var e = [{"name": "B", "score": 5, "time": 2.0}, {"name": "A", "score": 5, "time": 2.0}]; leaderboard(e); return e[0]["name"] => "A"
run: var e = [{"name": "B", "score": 1, "time": 2.0}, {"name": "A", "score": 9, "time": 2.0}]; podium(e); return e[0]["name"] => "B"
source: sort_custom => Use sort_custom with your own comparison.
--- hints
- Write a separate `compare(a, b)` function and pass it as `entries.sort_custom(compare)`.
- In `podium`, `duplicate()` first, sort the copy, then `slice(0, 3)` and `map` to names.
