# Functions
@id u3
@blurb Parameters, return values, typing, scope and recursion.

Functions let you name a piece of logic and reuse it. In Godot, almost everything you write lives inside a function.

=== u3-functions | Defining functions | 1
--- body
### Name it once, use it everywhere

```gdscript
func double(n):
    return n * 2

func _ready():
    print(double(21))   # 42
```

- `func double(n):` declares a function named `double` with one **parameter**, `n`.
- `return` sends a value back to whoever **called** the function, and ends the function right there.
- A function without `return` gives back `null`.

> **Printing isn't returning.** `print` shows text to *you*; `return` hands a value to the *code* that called the function. The checks call your functions directly and look at what they return.

### Your task

Write three small functions:

- `square(n)` returns `n * n`
- `is_even(n)` returns `true` if `n` is even, otherwise `false`
- `shout(text)` returns the text in uppercase with `"!"` added (use `text.to_upper()`)
--- starter
extends Node

func _ready():
    print(square(7))
    print(is_even(10))
    print(shout("hello"))

# write square, is_even and shout below
--- solution
extends Node

func _ready():
    print(square(7))
    print(is_even(10))
    print(shout("hello"))

# write square, is_even and shout below
func square(n):
    return n * n

func is_even(n):
    return n % 2 == 0

func shout(text):
    return text.to_upper() + "!"
--- checks
expect: square(7) => 49
expect: square(-3) => 9
expect: is_even(10) => true
expect: is_even(7) => false
expect: shout("hello") => "HELLO!"
hidden expect: shout("") => "!"
--- hints
- Functions go at the top level of the script, not inside `_ready()`.
- `n % 2 == 0` is already a `bool`, so you can `return` it directly.

=== u3-params | Parameters and defaults | 2
--- body
### Multiple parameters

Separate parameters with commas. Arguments are matched **by position**:

```gdscript
func damage(base, multiplier):
    return base * multiplier

print(damage(10, 3))   # 30
```

### Default values

Give a parameter a default and callers may leave it out. Defaulted parameters must come **last**:

```gdscript
func greet(name, greeting = "Hello"):
    return greeting + ", " + name + "!"

print(greet("Ada"))           # Hello, Ada!
print(greet("Ada", "Howdy"))  # Howdy, Ada!
```

Calling with too few or too many arguments is an error. Try it and read the message.

### Your task

Write `attack(power, crit = false, bonus = 0)` that returns the damage:

- start with `power + bonus`
- if `crit` is `true`, double the result

| Call | Result |
|---|---|
| `attack(10)` | `10` |
| `attack(10, true)` | `20` |
| `attack(10, false, 5)` | `15` |
| `attack(10, true, 5)` | `30` |
--- starter
extends Node

func _ready():
    print(attack(10), " ", attack(10, true, 5))

func attack(power):
    return power
--- solution
extends Node

func _ready():
    print(attack(10), " ", attack(10, true, 5))

func attack(power, crit = false, bonus = 0):
    var dmg = power + bonus
    if crit:
        dmg *= 2
    return dmg
--- checks
expect: attack(10) => 10
expect: attack(10, true) => 20
expect: attack(10, false, 5) => 15
expect: attack(10, true, 5) => 30
hidden expect: attack(0, true, 1) => 2
--- hints
- Change the signature to `func attack(power, crit = false, bonus = 0):`.
- Compute `var dmg = power + bonus`, then `if crit: dmg *= 2`.

=== u3-typed | Typed functions | 2
--- body
### Saying what goes in and what comes out

Type hints work on parameters and on the **return type** (after `->`):

```gdscript
func heal(hp: int, amount: int) -> int:
    return hp + amount
```

Now Godot rejects `heal("lots", 3)`, and if you forget to return an `int` it tells you. Use `-> void` for functions that return nothing:

```gdscript
func say_hi() -> void:
    print("hi")
```

Typed code catches mistakes earlier and runs faster in real Godot. Most professional GDScript is typed.

### Built-in helpers

| Function | Does |
|---|---|
| `min(a, b)` / `max(a, b)` | smaller / bigger value |
| `clamp(v, lo, hi)` | keeps `v` between `lo` and `hi` |
| `abs(x)` | distance from zero |

### Your task

Write a fully typed `apply_damage(hp: int, damage: int, armor: int) -> int`:

1. Armor absorbs damage: real damage is `damage - armor`, but **never less than 0**.
2. Return the new hp, which can **never go below 0**.

Example: `apply_damage(50, 20, 5)` returns `35`. `apply_damage(50, 3, 10)` returns `50`. `apply_damage(10, 99, 0)` returns `0`.
--- starter
extends Node

func _ready():
    print(apply_damage(50, 20, 5))

func apply_damage(hp, damage, armor):
    return hp - damage
--- solution
extends Node

func _ready():
    print(apply_damage(50, 20, 5))

func apply_damage(hp: int, damage: int, armor: int) -> int:
    var real := max(damage - armor, 0)
    return max(hp - real, 0)
--- checks
expect: apply_damage(50, 20, 5) => 35
expect: apply_damage(50, 3, 10) => 50
expect: apply_damage(10, 99, 0) => 0
hidden expect: apply_damage(1, 1, 0) => 0
source: hp\s*:\s*int => Type the hp parameter as int.
source: \)\s*->\s*int\s*: => Declare the return type with -> int
--- hints
- `max(damage - armor, 0)` stops the damage from going negative.
- Do the same trick for the result: `max(hp - real, 0)`.

=== u3-scope | Scope and member variables | 2
--- body
### Where does a variable live?

A variable declared **inside** a function is **local**. It exists only during that call and disappears afterwards.

A variable declared at the **top level** of the script is a **member variable**. It belongs to the node and keeps its value between calls:

```gdscript
extends Node

var score := 0          # member: lives as long as the node

func add_points(n):
    var bonus := 1      # local: gone after this call
    score += n + bonus
```

Local variables are also **block-scoped**: a `var` declared inside an `if` or a loop is gone when that block ends.

### Your task

The script tracks a player's `xp` and `level`. Write `gain_xp(amount)`:

1. Add `amount` to `xp`.
2. While `xp` is at least `100`: subtract `100` and add 1 to `level`.
3. Return the current `level`.

So from a fresh start, `gain_xp(250)` returns `3` and leaves `xp` at `50`.
--- starter
extends Node

var xp := 0
var level := 1

func _ready():
    print(gain_xp(250), " ", xp)

func gain_xp(amount):
    var xp = amount
    return level
--- solution
extends Node

var xp := 0
var level := 1

func _ready():
    print(gain_xp(250), " ", xp)

func gain_xp(amount):
    xp += amount
    while xp >= 100:
        xp -= 100
        level += 1
    return level
--- checks
expect: gain_xp(250) => 3
run: gain_xp(250); return xp => 50
run: gain_xp(60); gain_xp(60); return [level, xp] => [2, 20]
run: gain_xp(99); return level => 1
--- hints
- The starter has a bug: `var xp = amount` creates a **new local** `xp` that hides the member. Remove the `var`.
- Use `xp += amount`, then a `while xp >= 100:` loop.

=== u3-recursion | Recursion | 3
--- body
### Functions that call themselves

A **recursive** function solves a problem by calling itself on a smaller version of the same problem. Every recursive function needs:

1. a **base case** that stops the recursion, and
2. a **recursive case** that moves toward the base case.

```gdscript
func factorial(n: int) -> int:
    if n <= 1:               # base case
        return 1
    return n * factorial(n - 1)   # smaller problem
```

`factorial(4)` becomes `4 * factorial(3)`, then `4 * 3 * factorial(2)`, then `4 * 3 * 2 * 1`, which is `24`.

Forget the base case and the function calls itself forever until Godot reports a **stack overflow**. Try it.

### Your task

Solve both **without** `for` or `while` loops:

- `sum_digits(n)` returns the sum of the digits of a non-negative int. `sum_digits(1234)` is `10`. Hint: `n % 10` is the last digit and `n / 10` drops it.
- `power(base, exp)` returns `base` to the power `exp` (where `exp >= 0`) using only multiplication and recursion.
--- starter
extends Node

func _ready():
    print(sum_digits(1234))
    print(power(2, 10))

func sum_digits(n: int) -> int:
    return 0

func power(base: int, exp: int) -> int:
    return 1
--- solution
extends Node

func _ready():
    print(sum_digits(1234))
    print(power(2, 10))

func sum_digits(n: int) -> int:
    if n < 10:
        return n
    return n % 10 + sum_digits(n / 10)

func power(base: int, exp: int) -> int:
    if exp == 0:
        return 1
    return base * power(base, exp - 1)
--- checks
expect: sum_digits(1234) => 10
expect: sum_digits(7) => 7
expect: sum_digits(99999) => 45
expect: power(2, 10) => 1024
expect: power(5, 0) => 1
hidden expect: power(3, 4) => 81
nosource: \b(for|while)\b => Solve these with recursion, not loops.
nosource: \*\* => Use multiplication and recursion instead of the ** operator.
--- hints
- Base case for `sum_digits`: a single-digit number is its own sum.
- `power(base, exp)` equals `base * power(base, exp - 1)`, and `power(base, 0)` is `1`.

=== u3-primes | Challenge: Prime hunter | 3 | challenge
--- body
### Combining functions

A **prime** is a whole number greater than 1 whose only divisors are 1 and itself: 2, 3, 5, 7, 11, 13...

1. Write `is_prime(n: int) -> bool`.
2. Write `count_primes(limit: int) -> int` that returns how many primes are **less than** `limit`, using `is_prime`.

For speed, `is_prime` only needs to test divisors `d` while `d * d <= n`. If `n` had a divisor bigger than its square root, it would also have one smaller. The last check gives you a limited number of steps, so a slow version won't pass.
--- starter
extends Node

func _ready():
    print(count_primes(100))

func is_prime(n: int) -> bool:
    return false

func count_primes(limit: int) -> int:
    return 0
--- solution
extends Node

func _ready():
    print(count_primes(100))

func is_prime(n: int) -> bool:
    if n < 2:
        return false
    var d := 2
    while d * d <= n:
        if n % d == 0:
            return false
        d += 1
    return true

func count_primes(limit: int) -> int:
    var count := 0
    for n in range(2, limit):
        if is_prime(n):
            count += 1
    return count
--- checks
expect: is_prime(2) => true
expect: is_prime(1) => false
expect: is_prime(97) => true
expect: is_prime(91) => false
expect: count_primes(10) => 4
expect: count_primes(100) => 25
expect: count_primes(5000) => 669 within 400000
--- hints
- Anything below 2 isn't prime.
- Loop `d` from 2 while `d * d <= n`. If `n % d == 0`, it's not prime.
- `count_primes` loops over `range(2, limit)` and counts the `is_prime` hits.
