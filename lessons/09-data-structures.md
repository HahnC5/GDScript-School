# Data structures
@id u9
@blurb Stacks, queues, linked lists, hash maps, trees and heaps, built from scratch.

Arrays and dictionaries are general-purpose. Specialized **data structures** make particular operations fast. Building them yourself is the best way to understand what Godot's built-ins are doing for you.

=== u9-stack | Stacks | 2
--- body
### Last in, first out

A **stack** is like a pile of plates: you only touch the **top**. It supports:

- `push(x)` puts `x` on top
- `pop()` removes and returns the top
- `peek()` looks at the top without removing it

All three are O(1) when built on the end of an array (`append` / `pop_back`).

Stacks are everywhere: undo history, the function call stack (that's what overflows in infinite recursion!), and parsing nested structures.

### Your task

1. Finish `class Stack` with `push`, `pop` (returns `null` when empty), `peek` (`null` when empty), `is_empty()` and `size()`.
2. Write `is_balanced(text)` using a Stack: every `(`, `[` and `{` must be closed by the matching bracket in the right order. Other characters are ignored.

`is_balanced("{[()()]}")` is `true`. `is_balanced("([)]")` is `false`.
--- starter
extends Node

class Stack:
    var items := []

func _ready():
    print(is_balanced("func(a[1], {b: 2})"))

func is_balanced(text):
    return false
--- solution
extends Node

class Stack:
    var items := []

    func push(x):
        items.append(x)

    func pop():
        if items.is_empty():
            return null
        return items.pop_back()

    func peek():
        if items.is_empty():
            return null
        return items[-1]

    func is_empty() -> bool:
        return items.is_empty()

    func size() -> int:
        return items.size()

func _ready():
    print(is_balanced("func(a[1], {b: 2})"))

func is_balanced(text):
    var pairs = {")": "(", "]": "[", "}": "{"}
    var stack = Stack.new()
    for ch in text:
        if ch in "([{":
            stack.push(ch)
        elif ch in ")]}":
            if stack.pop() != pairs[ch]:
                return false
    return stack.is_empty()
--- checks
run: var s = Stack.new(); s.push(1); s.push(2); return [s.pop(), s.peek(), s.size()] => [2, 1, 1]
run: var s = Stack.new(); return [s.pop(), s.peek(), s.is_empty()] => [null, null, true]
expect: is_balanced("{[()()]}") => true
expect: is_balanced("([)]") => false
expect: is_balanced("((") => false
expect: is_balanced("())") => false
expect: is_balanced("func(a[1], {b: 2})") => true
expect: is_balanced("") => true
--- hints
- Push every opening bracket. On a closing bracket, pop and check that it's the matching opener.
- A dictionary like `{")": "(", ...}` maps each closer to its opener.
- At the end the stack must be empty, or something was never closed.

=== u9-queue | Queues | 2
--- body
### First in, first out

A **queue** is a line at a shop: you join at the back and leave from the front. It's used for turn orders, event processing and (coming up) breadth-first search.

The naive way is `arr.append(x)` to enqueue and `arr.pop_front()` to dequeue. But `pop_front` shifts **every** remaining element, so it's O(n).

### O(1) with a moving head

Instead, keep a `head` index pointing to the front, and never physically remove anything. Dequeueing just moves `head` forward:

```
items: [a, b, c, d]     head = 0   front is a
dequeue -> a            head = 1   front is b
```

(A real implementation would occasionally compact the array to reclaim memory. We'll skip that here.)

### Your task

1. Finish `class Queue` with `enqueue(x)`, `dequeue()` (`null` if empty), `front()` (`null` if empty), `size()` and `is_empty()`, using a `head` index. Don't use `pop_front` or `remove_at`.
2. Write `turn_order(names, rounds)` that simulates a round-robin: each turn the first character in the queue acts (record their name) and then rejoins at the back. Return the list of names for `rounds` turns.
--- starter
extends Node

class Queue:
    var items := []
    var head := 0

func _ready():
    print(turn_order(["Knight", "Mage", "Rogue"], 5))

func turn_order(names, rounds):
    return []
--- solution
extends Node

class Queue:
    var items := []
    var head := 0

    func enqueue(x):
        items.append(x)

    func dequeue():
        if is_empty():
            return null
        var x = items[head]
        head += 1
        return x

    func front():
        if is_empty():
            return null
        return items[head]

    func size() -> int:
        return items.size() - head

    func is_empty() -> bool:
        return size() == 0

func _ready():
    print(turn_order(["Knight", "Mage", "Rogue"], 5))

func turn_order(names, rounds):
    var q = Queue.new()
    for n in names:
        q.enqueue(n)
    var log = []
    for i in rounds:
        var who = q.dequeue()
        log.append(who)
        q.enqueue(who)
    return log
--- checks
run: var q = Queue.new(); q.enqueue(1); q.enqueue(2); q.enqueue(3); return [q.dequeue(), q.dequeue(), q.size(), q.front()] => [1, 2, 1, 3]
run: var q = Queue.new(); return [q.dequeue(), q.front(), q.is_empty(), q.size()] => [null, null, true, 0]
run: var q = Queue.new(); q.enqueue("a"); q.dequeue(); q.enqueue("b"); return [q.size(), q.front()] => [1, "b"]
expect: turn_order(["Knight", "Mage", "Rogue"], 5) => ["Knight", "Mage", "Rogue", "Knight", "Mage"]
expect: turn_order(["Solo"], 3) => ["Solo", "Solo", "Solo"]
nosource: pop_front|remove_at => Use the head index instead of removing from the front.
--- hints
- `size()` is `items.size() - head`.
- `dequeue` reads `items[head]` and then does `head += 1`.

=== u9-linked-list | Linked lists | 3
--- body
### Nodes pointing at nodes

A **linked list** stores each value in a small object that also holds a reference to the **next** one:

```
head -> [3 | •] -> [7 | •] -> [1 | null]
```

```gdscript
class ListNode:
    var value
    var next = null
    func _init(v):
        value = v
```

(We call it `ListNode` because `Node` is already Godot's scene node class.)

Inserting at the front is O(1): no shifting, just re-pointing. Reading the 500th element is O(n), because you have to walk there. Walking a list:

```gdscript
var cur = head
while cur != null:
    print(cur.value)
    cur = cur.next
```

### Your task

Complete `class LinkedList`:

- `push_front(v)` adds at the front in O(1)
- `to_array()` returns the values in order
- `size()` counts the nodes
- `reverse()` reverses the list **in place** by re-pointing `next` references. Don't build a new array or new nodes. Keep track of `prev`, `cur` and `next` as you walk.
--- starter
extends Node

class ListNode:
    var value
    var next = null
    func _init(v):
        value = v

class LinkedList:
    var head = null

func _ready():
    var list = LinkedList.new()
    for v in [1, 2, 3]:
        list.push_front(v)
    print(list.to_array())
    list.reverse()
    print(list.to_array())
--- solution
extends Node

class ListNode:
    var value
    var next = null
    func _init(v):
        value = v

class LinkedList:
    var head = null

    func push_front(v):
        var n = ListNode.new(v)
        n.next = head
        head = n

    func to_array() -> Array:
        var out = []
        var cur = head
        while cur != null:
            out.append(cur.value)
            cur = cur.next
        return out

    func size() -> int:
        var count := 0
        var cur = head
        while cur != null:
            count += 1
            cur = cur.next
        return count

    func reverse():
        var prev = null
        var cur = head
        while cur != null:
            var nxt = cur.next
            cur.next = prev
            prev = cur
            cur = nxt
        head = prev

func _ready():
    var list = LinkedList.new()
    for v in [1, 2, 3]:
        list.push_front(v)
    print(list.to_array())
    list.reverse()
    print(list.to_array())
--- checks
output:
    [3, 2, 1]
    [1, 2, 3]
run: var l = LinkedList.new(); return [l.to_array(), l.size()] => [[], 0]
run: var l = LinkedList.new(); l.push_front("b"); l.push_front("a"); return [l.to_array(), l.size()] => [["a", "b"], 2]
run: var l = LinkedList.new(); for v in range(5): l.push_front(v); var first = l.head; l.reverse(); return [l.to_array(), first.next == null] => [[0, 1, 2, 3, 4], true]
nosource: reverse\(\)\s*:\s*\n[\s\S]*?to_array\(\)[\s\S]*?func => Reverse by re-pointing next, not by converting to an array.
--- hints
- `push_front`: make a ListNode, point its `next` at the old head, then make it the head.
- `reverse`: walk with `prev = null`, `cur = head`. Each step: save `cur.next`, point `cur.next` back at `prev`, then advance both.
- At the end, `head = prev`.

=== u9-hash-map | How dictionaries work | 4
--- body
### Hashing

How can a Dictionary find a key instantly without scanning everything? It uses a **hash function** that turns a key into a number, and uses that number to pick a **bucket**:

```
hash("sword") % 8  ->  bucket 3
```

To look up `"sword"`, compute the same hash, jump straight to bucket 3, and search only the few entries there. Different keys can land in the same bucket (a **collision**), so each bucket is a small array of `[key, value]` pairs.

When buckets get too crowded, the table **resizes** (for example, doubling the bucket count) and re-inserts everything. That keeps the average cost of operations at O(1).

A simple string hash:

```gdscript
func hash_key(key: String) -> int:
    var h := 0
    for ch in key:
        h = (h * 31 + ch.unicode_at(0)) % 1000003
    return h
```

### Your task

Complete `class HashMap` (keys are Strings):

- `put(key, value)` inserts or **updates**
- `get_value(key, default = null)`
- `has_key(key)` and `remove(key)` (returns whether something was removed)
- `count` tracks the number of entries
- when `count` exceeds `buckets.size() * 2`, call `_resize()` to **double** the bucket count and re-insert every pair

Don't use a Dictionary inside the class. That would be cheating!
--- starter
extends Node

class HashMap:
    var buckets := []
    var count := 0

    func _init(size := 4):
        for i in size:
            buckets.append([])

    func hash_key(key: String) -> int:
        var h := 0
        for ch in key:
            h = (h * 31 + ch.unicode_at(0)) % 1000003
        return h

func _ready():
    var m = HashMap.new()
    m.put("hp", 10)
    m.put("mp", 3)
    m.put("hp", 7)
    print(m.get_value("hp"), " ", m.count)
--- solution
extends Node

class HashMap:
    var buckets := []
    var count := 0

    func _init(size := 4):
        for i in size:
            buckets.append([])

    func hash_key(key: String) -> int:
        var h := 0
        for ch in key:
            h = (h * 31 + ch.unicode_at(0)) % 1000003
        return h

    func _bucket(key: String) -> Array:
        return buckets[hash_key(key) % buckets.size()]

    func put(key: String, value) -> void:
        var b = _bucket(key)
        for pair in b:
            if pair[0] == key:
                pair[1] = value
                return
        b.append([key, value])
        count += 1
        if count > buckets.size() * 2:
            _resize()

    func get_value(key: String, default = null):
        for pair in _bucket(key):
            if pair[0] == key:
                return pair[1]
        return default

    func has_key(key: String) -> bool:
        for pair in _bucket(key):
            if pair[0] == key:
                return true
        return false

    func remove(key: String) -> bool:
        var b = _bucket(key)
        for i in range(b.size()):
            if b[i][0] == key:
                b.remove_at(i)
                count -= 1
                return true
        return false

    func _resize() -> void:
        var old = buckets
        buckets = []
        for i in old.size() * 2:
            buckets.append([])
        for b in old:
            for pair in b:
                _bucket(pair[0]).append(pair)

func _ready():
    var m = HashMap.new()
    m.put("hp", 10)
    m.put("mp", 3)
    m.put("hp", 7)
    print(m.get_value("hp"), " ", m.count)
--- checks
output: 7 2
run: var m = HashMap.new(); m.put("a", 1); return [m.get_value("a"), m.get_value("zzz"), m.get_value("zzz", 0)] => [1, null, 0]
run: var m = HashMap.new(); m.put("a", 1); return [m.has_key("a"), m.remove("a"), m.remove("a"), m.has_key("a"), m.count] => [true, true, false, false, 0]
run: var m = HashMap.new(); for i in 50: m.put("k" + str(i), i); return [m.count, m.get_value("k37"), m.buckets.size() >= 25] => [50, 37, true]
nosource: \{\s*\}|Dictionary => Build it from buckets of arrays, without a Dictionary.
--- hints
- A helper `_bucket(key)` that returns `buckets[hash_key(key) % buckets.size()]` keeps the other methods short.
- In `put`, first look for an existing pair with the same key and update it. Otherwise append `[key, value]` and increase `count`.
- `_resize` keeps the old buckets, makes a list twice as long, and re-inserts every pair.

=== u9-bst | Binary search trees | 4
--- body
### A sorted structure you can grow

A **binary search tree** (BST) is made of nodes with up to two children, and one rule: everything in the **left** subtree is smaller than the node, and everything in the **right** subtree is larger.

```
        8
      /   \
     3     10
    / \      \
   1   6      14
```

Searching follows a single path down. Go left if smaller, right if larger. On a balanced tree that's **O(log n)**, like binary search, but you can also insert quickly.

Trees are naturally **recursive**. An **in-order traversal** (left subtree, then node, then right subtree) visits the values in **sorted order**:

```gdscript
func in_order(node, out):
    if node == null:
        return
    in_order(node.left, out)
    out.append(node.value)
    in_order(node.right, out)
```

### Your task

Complete `class BST`:

- `insert(v)`. Ignore duplicates.
- `contains(v) -> bool`
- `to_sorted() -> Array` using in-order traversal
- `height() -> int`. An empty tree has height 0, and a single node has height 1.
- `min_value()`, which returns `null` for an empty tree
--- starter
extends Node

class TreeNode:
    var value
    var left = null
    var right = null
    func _init(v):
        value = v

class BST:
    var root = null

func _ready():
    var t = BST.new()
    for v in [8, 3, 10, 1, 6, 14, 4, 7, 13]:
        t.insert(v)
    print(t.to_sorted(), " height ", t.height())
--- solution
extends Node

class TreeNode:
    var value
    var left = null
    var right = null
    func _init(v):
        value = v

class BST:
    var root = null

    func insert(v) -> void:
        root = _insert(root, v)

    func _insert(node, v):
        if node == null:
            return TreeNode.new(v)
        if v < node.value:
            node.left = _insert(node.left, v)
        elif v > node.value:
            node.right = _insert(node.right, v)
        return node

    func contains(v) -> bool:
        var cur = root
        while cur != null:
            if v == cur.value:
                return true
            cur = cur.left if v < cur.value else cur.right
        return false

    func to_sorted() -> Array:
        var out = []
        _in_order(root, out)
        return out

    func _in_order(node, out) -> void:
        if node == null:
            return
        _in_order(node.left, out)
        out.append(node.value)
        _in_order(node.right, out)

    func height() -> int:
        return _height(root)

    func _height(node) -> int:
        if node == null:
            return 0
        return 1 + max(_height(node.left), _height(node.right))

    func min_value():
        if root == null:
            return null
        var cur = root
        while cur.left != null:
            cur = cur.left
        return cur.value

func _ready():
    var t = BST.new()
    for v in [8, 3, 10, 1, 6, 14, 4, 7, 13]:
        t.insert(v)
    print(t.to_sorted(), " height ", t.height())
--- checks
output: [1, 3, 4, 6, 7, 8, 10, 13, 14] height 4
run: var t = BST.new(); for v in [5, 2, 8, 2]: t.insert(v); return t.to_sorted() => [2, 5, 8]
run: var t = BST.new(); for v in [5, 2, 8]: t.insert(v); return [t.contains(8), t.contains(3)] => [true, false]
run: var t = BST.new(); return [t.to_sorted(), t.height(), t.min_value(), t.contains(1)] => [[], 0, null, false]
run: var t = BST.new(); for v in range(10): t.insert(v); return t.height() => 10
run: var t = BST.new(); for v in [50, 30, 70, 20]: t.insert(v); return t.min_value() => 20
--- hints
- Recursive insert is neat: `_insert(node, v)` returns the (possibly new) subtree root, and `insert` does `root = _insert(root, v)`.
- `contains` can loop down the tree: go left if `v < cur.value`, otherwise go right.
- Height of a node is `1 + max(height(left), height(right))`.

=== u9-heap | Challenge: Priority queue (binary heap) | 5 | challenge
--- body
### Always get the smallest, fast

A **priority queue** hands out the **smallest** item first, regardless of insertion order. It's used in pathfinding (next unit!), AI schedulers and event systems.

A **binary min-heap** stores a complete binary tree **inside an array**:

- the children of index `i` are at `2*i + 1` and `2*i + 2`
- the parent of `i` is at `(i - 1) / 2`
- rule: every parent is `<=` its children, so the minimum is always at index `0`

**Push**: append at the end, then **sift up**. While smaller than its parent, swap with the parent.

**Pop**: take index 0, move the **last** element to index 0, then **sift down**. While bigger than the smaller child, swap with that child.

Both are **O(log n)**.

### Your task

Complete `class MinHeap` with `push(v)`, `pop()` (`null` when empty), `peek()`, `size()`. Then write `heap_sort(arr)` that returns a new sorted array using your heap.

The step-limited check pushes and pops 3,000 values. A sorted-array approach with insertion won't fit.
--- starter
extends Node

class MinHeap:
    var data := []

func _ready():
    print(heap_sort([5, 3, 8, 1, 9, 2]))

func heap_sort(arr):
    return arr
--- solution
extends Node

class MinHeap:
    var data := []

    func size() -> int:
        return data.size()

    func peek():
        return null if data.is_empty() else data[0]

    func push(v) -> void:
        data.append(v)
        var i = data.size() - 1
        while i > 0:
            var parent = (i - 1) / 2
            if data[i] >= data[parent]:
                break
            var tmp = data[i]
            data[i] = data[parent]
            data[parent] = tmp
            i = parent

    func pop():
        if data.is_empty():
            return null
        var top = data[0]
        var last = data.pop_back()
        if data.is_empty():
            return top
        data[0] = last
        var i := 0
        var n = data.size()
        while true:
            var l = 2 * i + 1
            var r = l + 1
            var smallest = i
            if l < n and data[l] < data[smallest]:
                smallest = l
            if r < n and data[r] < data[smallest]:
                smallest = r
            if smallest == i:
                break
            var tmp = data[i]
            data[i] = data[smallest]
            data[smallest] = tmp
            i = smallest
        return top

func _ready():
    print(heap_sort([5, 3, 8, 1, 9, 2]))

func heap_sort(arr):
    var h = MinHeap.new()
    for v in arr:
        h.push(v)
    var out = []
    while h.size() > 0:
        out.append(h.pop())
    return out
--- checks
run: var h = MinHeap.new(); for v in [5, 3, 8, 1]: h.push(v); return [h.peek(), h.size()] => [1, 4]
run: var h = MinHeap.new(); for v in [5, 3, 8, 1]: h.push(v); return [h.pop(), h.pop(), h.pop(), h.pop(), h.pop()] => [1, 3, 5, 8, null]
expect: heap_sort([5, 3, 8, 1, 9, 2]) => [1, 2, 3, 5, 8, 9]
expect: heap_sort([]) => []
expect: heap_sort([2, 2, 1]) => [1, 2, 2]
run: var a = range(3000); a.shuffle(); return heap_sort(a) == range(3000) => true within 900000
nosource: \.(sort|sort_custom|min|bsearch|insert)\( => Build the heap logic yourself.
--- hints
- Sift up: compute `parent = (i - 1) / 2`, swap while `data[i] < data[parent]`.
- Sift down: find the smallest of `i`, `2*i+1` and `2*i+2` (checking bounds). If it's `i`, stop. Otherwise swap and continue from there.
- In `pop`, handle the "only one element" case before moving the last element to the front.
