# Decisions and loops
@id u2
@blurb if/elif/else, logic, while, for, match.

Games are full of decisions (*is the player dead?*) and repetition (*spawn 10 enemies*). This unit covers both.

=== u2-if | if and else | 1
--- body
### Branching

An `if` statement runs its block only when a condition is `true`:

```gdscript
var hp := 25
if hp < 30:
    print("Low health!")
else:
    print("Healthy")
```

Comparison operators produce `bool` values:

| Operator | Means |
|---|---|
| `==` | equal to (two `=`!) |
| `!=` | not equal to |
| `<` `>` | less / greater than |
| `<=` `>=` | less / greater or equal |

> A single `=` **assigns** a value. `==` **compares** two values. Mixing them up is the most common beginner bug.

### Your task

The starter has a variable `ammo`. Print `Reload!` if `ammo` is `0`, otherwise print `Fire!`.

Then make `ammo` equal to `0` and press **Run** again to see the other branch. The checks will test your `if` with different values.
--- starter
extends Node

var ammo := 6

func _ready():
    shoot()

func shoot():
    # print "Reload!" when ammo is 0, otherwise "Fire!"
    pass
--- solution
extends Node

var ammo := 6

func _ready():
    shoot()

func shoot():
    # print "Reload!" when ammo is 0, otherwise "Fire!"
    if ammo == 0:
        print("Reload!")
    else:
        print("Fire!")
--- checks
output: Fire!
prints: ammo = 0; shoot() => Reload!
prints: ammo = 1; shoot() => Fire!
source: \bif\b => Use an if statement.
source: \belse\b => Use else for the other case.
--- hints
- The condition is `ammo == 0`. Remember it's two equals signs.
- `else:` lines up with `if`, and both blocks are indented one more tab.

=== u2-elif | elif and logic | 2
--- body
### More than two choices

Chain conditions with `elif` ("else if"). Godot checks them **top to bottom** and runs only the **first** block that matches:

```gdscript
if speed > 200:
    print("Fast")
elif speed > 100:
    print("Medium")
else:
    print("Slow")
```

### Combining conditions

| Operator | True when |
|---|---|
| `a and b` | both are true |
| `a or b` | at least one is true |
| `not a` | `a` is false |

```gdscript
if has_key and not door_locked:
    print("Come in")
```

### Your task

Write `rank(score)` so it **returns** a letter. (You'll learn functions properly in the next unit. For now, `return` just hands a value back.)

| score | rank |
|---|---|
| 90 or more | `"S"` |
| 75 to 89 | `"A"` |
| 50 to 74 | `"B"` |
| below 50 | `"C"` |

Also write `can_enter(level, has_pass)`. It returns `true` if the player's `level` is at least `10` **or** they have a pass (`has_pass` is `true`), and `false` otherwise.
--- starter
extends Node

func _ready():
    print(rank(95), rank(80), rank(50), rank(12))
    print(can_enter(3, true))

func rank(score):
    return "C"

func can_enter(level, has_pass):
    return false
--- solution
extends Node

func _ready():
    print(rank(95), rank(80), rank(50), rank(12))
    print(can_enter(3, true))

func rank(score):
    if score >= 90:
        return "S"
    elif score >= 75:
        return "A"
    elif score >= 50:
        return "B"
    else:
        return "C"

func can_enter(level, has_pass):
    return level >= 10 or has_pass
--- checks
expect: rank(95) => "S"
expect: rank(90) => "S"
expect: rank(89) => "A"
expect: rank(75) => "A"
expect: rank(74) => "B"
expect: rank(50) => "B"
expect: rank(0) => "C"
expect: can_enter(3, true) => true
expect: can_enter(10, false) => true
expect: can_enter(9, false) => false
source: \belif\b => Use elif for the middle ranks.
--- hints
- Check the highest rank first: `if score >= 90:`. Then the order of the elifs does the rest.
- `can_enter` can be a single line: `return level >= 10 or has_pass`.

=== u2-while | while loops | 2
--- body
### Repeat while true

A `while` loop keeps running its block **as long as** its condition stays `true`:

```gdscript
var fuel := 3
while fuel > 0:
    print("Burning... ", fuel)
    fuel -= 1
print("Out of fuel")
```

Output:

```
Burning... 3
Burning... 2
Burning... 1
Out of fuel
```

> If the condition never becomes `false`, the loop runs forever and the game freezes. This playground stops runaway loops after a few million steps, but in Godot your game would hang. Always make sure something inside the loop moves you toward the end.

### Your task

Print a countdown from `5` down to `1`, then `Liftoff!`, using a `while` loop.
--- starter
extends Node

func _ready():
    var count := 5
    # loop here
--- solution
extends Node

func _ready():
    var count := 5
    # loop here
    while count > 0:
        print(count)
        count -= 1
    print("Liftoff!")
--- checks
output:
    5
    4
    3
    2
    1
    Liftoff!
source: \bwhile\b => Use a while loop.
--- hints
- Loop `while count > 0:`.
- Inside the loop: print `count`, then subtract 1.
- `print("Liftoff!")` goes after the loop, not indented inside it.

=== u2-for | for loops and range | 2
--- body
### Counting loops

When you know how many times to repeat, a `for` loop is simpler. `range()` produces numbers:

| Code | Numbers |
|---|---|
| `range(4)` | 0, 1, 2, 3 |
| `range(2, 5)` | 2, 3, 4 |
| `range(0, 10, 3)` | 0, 3, 6, 9 |
| `range(5, 0, -1)` | 5, 4, 3, 2, 1 |

The end number is **never included**.

```gdscript
for i in range(3):
    print("Spawning enemy ", i)
```

In GDScript you can also loop over a number directly. `for i in 3:` is the same as `range(3)`.

### Accumulating

A very common pattern is to build up a total inside a loop:

```gdscript
var total := 0
for n in range(1, 4):
    total += n      # 1, then 3, then 6
print(total)        # 6
```

### Your task

Write `sum_to(n)` so it returns the sum `1 + 2 + ... + n` using a `for` loop. For example `sum_to(4)` is `10`.

Then write `evens_between(a, b)` so it returns how many **even** numbers there are from `a` to `b`, **including both ends**. For example `evens_between(3, 9)` is `3` (4, 6 and 8). Hint: `n % 2 == 0` means `n` is even.
--- starter
extends Node

func _ready():
    print(sum_to(100))
    print(evens_between(3, 9))

func sum_to(n):
    var total := 0
    return total

func evens_between(a, b):
    var count := 0
    return count
--- solution
extends Node

func _ready():
    print(sum_to(100))
    print(evens_between(3, 9))

func sum_to(n):
    var total := 0
    for i in range(1, n + 1):
        total += i
    return total

func evens_between(a, b):
    var count := 0
    for i in range(a, b + 1):
        if i % 2 == 0:
            count += 1
    return count
--- checks
expect: sum_to(4) => 10
expect: sum_to(100) => 5050
expect: sum_to(1) => 1
expect: evens_between(3, 9) => 3
expect: evens_between(2, 2) => 1
hidden expect: evens_between(-4, 4) => 5
source: \bfor\b => Use a for loop.
--- hints
- `range(1, n + 1)` gives 1 through n, because the end isn't included.
- In `evens_between`, loop over `range(a, b + 1)` and add 1 to `count` when `i % 2 == 0`.

=== u2-break | break, continue and strings | 2
--- body
### Looping over text

A `for` loop can walk through each character of a String:

```gdscript
for ch in "abc":
    print(ch)     # a, b, c on separate lines
```

The `in` operator also checks whether something is **inside** something else:

```gdscript
print("a" in "cat")     # true
print("z" in "cat")     # false
```

### Skipping and stopping

- `continue` skips the rest of this pass and jumps to the next one.
- `break` exits the loop immediately.

```gdscript
for i in range(10):
    if i == 2:
        continue       # skip 2
    if i == 5:
        break          # stop at 5
    print(i)           # 0, 1, 3, 4
```

### Your task

1. `count_vowels(word)` returns how many vowels (`a e i o u`, lowercase is fine) are in `word`.
2. `first_digit(text)` returns the **first** character of `text` that is a digit (`"0"` to `"9"`), or `"none"` if there isn't one. Use `break` or return early.
--- starter
extends Node

func _ready():
    print(count_vowels("godot engine"))
    print(first_digit("level42"))

func count_vowels(word):
    return 0

func first_digit(text):
    return "none"
--- solution
extends Node

func _ready():
    print(count_vowels("godot engine"))
    print(first_digit("level42"))

func count_vowels(word):
    var count := 0
    for ch in word:
        if ch in "aeiou":
            count += 1
    return count

func first_digit(text):
    var found = "none"
    for ch in text:
        if ch in "0123456789":
            found = ch
            break
    return found
--- checks
expect: count_vowels("godot engine") => 5
expect: count_vowels("rhythm") => 0
expect: count_vowels("aaa") => 3
expect: first_digit("level42") => "4"
expect: first_digit("abc") => "none"
hidden expect: first_digit("9lives") => "9"
--- hints
- `if ch in "aeiou":` is a neat way to test for a vowel.
- For `first_digit`, test `ch in "0123456789"` and return (or `break`) as soon as you find one.

=== u2-match | match | 2
--- body
### Matching values

When you compare one value against many options, `match` is cleaner than a long `elif` chain:

```gdscript
match weapon:
    "sword":
        print("Slash!")
    "bow", "crossbow":
        print("Shoot!")     # several patterns, separated by commas
    _:
        print("Punch!")     # _ matches anything (the default)
```

Godot runs the **first** pattern that matches, then leaves the match. There's no fall-through.

Patterns can be literals (numbers, strings), `_`, or a **binding** with `var` that captures the value:

```gdscript
match n:
    0:
        print("zero")
    var other:
        print("got ", other)
```

### Your task

Write `day_name(n)` that returns `"Mon"` for 1, `"Tue"` for 2, ... `"Sun"` for 7, and `"???"` for anything else.

Then write `describe(item)` that returns:
- `"heal"` for `"potion"` or `"herb"`
- `"key"` for `"key"`
- `"junk"` for anything else
--- starter
extends Node

func _ready():
    print(day_name(3), " ", describe("herb"))

func day_name(n):
    return "???"

func describe(item):
    return "junk"
--- solution
extends Node

func _ready():
    print(day_name(3), " ", describe("herb"))

func day_name(n):
    match n:
        1:
            return "Mon"
        2:
            return "Tue"
        3:
            return "Wed"
        4:
            return "Thu"
        5:
            return "Fri"
        6:
            return "Sat"
        7:
            return "Sun"
        _:
            return "???"

func describe(item):
    match item:
        "potion", "herb":
            return "heal"
        "key":
            return "key"
        _:
            return "junk"
--- checks
expect: day_name(1) => "Mon"
expect: day_name(5) => "Fri"
expect: day_name(7) => "Sun"
expect: day_name(8) => "???"
expect: describe("potion") => "heal"
expect: describe("herb") => "heal"
expect: describe("key") => "key"
expect: describe("rock") => "junk"
source: \bmatch\b => Use a match statement.
--- hints
- Each pattern is followed by `:` and an indented block.
- `"potion", "herb":` matches either one.

=== u2-fizzbuzz | Challenge: FizzBuzz | 3 | challenge
--- body
### The classic

Write `fizzbuzz(n)` that **prints** the numbers from `1` to `n`, one per line, but:

- for multiples of 3, print `Fizz` instead of the number
- for multiples of 5, print `Buzz`
- for multiples of **both** 3 and 5, print `FizzBuzz`

`_ready()` already calls `fizzbuzz(15)`. The output should end with `14` and then `FizzBuzz`.

Think about the order of your checks: which case has to come first?
--- starter
extends Node

func _ready():
    fizzbuzz(15)

func fizzbuzz(n):
    pass
--- solution
extends Node

func _ready():
    fizzbuzz(15)

func fizzbuzz(n):
    for i in range(1, n + 1):
        if i % 15 == 0:
            print("FizzBuzz")
        elif i % 3 == 0:
            print("Fizz")
        elif i % 5 == 0:
            print("Buzz")
        else:
            print(i)
--- checks
output:
    1
    2
    Fizz
    4
    Buzz
    Fizz
    7
    8
    Fizz
    Buzz
    11
    Fizz
    13
    14
    FizzBuzz
--- hints
- Loop `for i in range(1, n + 1):`.
- Check "divisible by both" **first**: `i % 3 == 0 and i % 5 == 0` (or `i % 15 == 0`).
