# First steps
@id u1
@blurb Scripts, printing, variables, types and math.

Every Godot game is built from **nodes**, and nodes get their behavior from **scripts**. In this unit you'll write your first scripts and learn how to store and calculate values.

=== u1-hello | Hello, Godot | 1
--- body
### Your first script

A GDScript file usually starts by saying which kind of node it is attached to:

```gdscript
extends Node
```

Godot calls special functions on your node at certain moments. The most important one is `_ready()`, which runs once when the node enters the scene, a bit like "start" in other engines.

```gdscript
extends Node

func _ready():
    print("I'm alive!")
```

- `func` starts a function.
- The colon `:` at the end opens a **block**.
- Everything inside the block is **indented** by one tab. Indentation is how GDScript knows what belongs to the function.
- `print()` writes text to the Output panel (here, the **Console** tab).

> Text in quotes is a **String**. Strings can use "double" or 'single' quotes.

### Your task

Change the script so it prints exactly `Hello, Godot!`, then press **Run** (or <kbd>Ctrl</kbd>+<kbd>Enter</kbd>). When it looks right, press **Check**.
--- starter
extends Node

func _ready():
    print("Hello, world!")
--- solution
extends Node

func _ready():
    print("Hello, Godot!")
--- checks
output: Hello, Godot!
--- hints
- Only the text inside the quotes needs to change.
- Capital letters and punctuation matter: `Hello, Godot!`

=== u1-print | Printing more | 1
--- body
### One print, many values

`print()` accepts any number of values and glues them together **with no spaces**:

```gdscript
print("Level ", 3, " of ", 10)   # Level 3 of 10
```

If you want spaces added automatically, use `prints()`:

```gdscript
prints("Ready", "set", "go")     # Ready set go
```

Each `print` call starts a new line.

### Comments

Anything after a `#` is a **comment**. Godot ignores it, so it's only for humans:

```gdscript
# This whole line is a comment
print("Hi")  # this part is a comment too
```

### Your task

Print these three lines, in order:

```
Score: 100
Lives: 3
Game Over
```

For the first two lines, pass the number as a **separate argument** to `print`, like `print("Score: ", 100)`.
--- starter
extends Node

func _ready():
    # Print the three lines here
    pass
--- solution
extends Node

func _ready():
    # Print the three lines here
    print("Score: ", 100)
    print("Lives: ", 3)
    print("Game Over")
--- checks
output:
    Score: 100
    Lives: 3
    Game Over
source: print\(\s*"Score: "\s*,\s*100\s*\) => Pass 100 as its own argument: print("Score: ", 100)
--- hints
- `pass` is a placeholder that does nothing. Replace it with your `print` calls.
- Each `print` goes on its own line, indented one tab inside `_ready()`.

=== u1-variables | Variables | 1
--- body
### Remembering things

A **variable** is a named box that holds a value. Create one with `var`:

```gdscript
var player_name = "Ada"
var lives = 3
print(player_name, " has ", lives, " lives")
```

You can change what's in the box later with `=`:

```gdscript
lives = lives - 1
```

There are shortcuts for updating a variable using its own value:

| Shortcut | Means |
|---|---|
| `lives -= 1` | `lives = lives - 1` |
| `score += 50` | `score = score + 50` |
| `power *= 2` | `power = power * 2` |

> Variable names use `snake_case`: lowercase words joined by underscores.

### Your task

1. Create a variable `coins` set to `10`.
2. The player picks up 5 coins: add 5 using `+=`.
3. The player buys a potion for 8 coins: subtract 8 using `-=`.
4. Print `Coins left: 7` using the variable, not the number 7 itself.
--- starter
extends Node

func _ready():
    var coins = 10
    # update coins here

    print("Coins left: ", coins)
--- solution
extends Node

func _ready():
    var coins = 10
    # update coins here
    coins += 5
    coins -= 8
    print("Coins left: ", coins)
--- checks
output: Coins left: 7
source: coins\s*\+=\s*5 => Use += to add the 5 coins.
source: coins\s*-=\s*8 => Use -= to spend the 8 coins.
nosource: print\([^)]*\b7\b => Print the variable, not the literal number 7.
--- hints
- `coins += 5` adds 5 to whatever is already in `coins`.
- Your print should still say `print("Coins left: ", coins)`.

=== u1-types | Types | 1
--- body
### What kind of value is it?

Every value in GDScript has a **type**. The four you'll use constantly:

| Type | Examples | Used for |
|---|---|---|
| `int` | `3`, `-12`, `0` | whole numbers: lives, ammo, levels |
| `float` | `3.5`, `0.25`, `9.81` | numbers with decimals: speed, time |
| `String` | `"Ada"`, `"Game Over"` | text |
| `bool` | `true`, `false` | yes/no: is_jumping, has_key |

### Type hints

You can lock a variable to one type with a **type hint**. Godot will then stop you from putting the wrong kind of value in it, which catches bugs early:

```gdscript
var speed: float = 120.0
var hero: String = "Ada"
var has_key: bool = false
```

Or let Godot **infer** the type from the starting value with `:=`:

```gdscript
var lives := 3        # lives is an int forever now
lives = "three"       # Error! A String can't go in an int variable
```

> An `int` stored in a `float` variable becomes a float: `var s: float = 5` holds `5.0`.

### Your task

Declare these four variables **with type hints** (either `: type =` or `:=`), then print each on its own line:

- `level` is the int `4`
- `gravity` is the float `9.8`
- `title` is the String `"Cave"`
- `is_boss_level` is the bool `true`
--- starter
extends Node

func _ready():
    # declare the four typed variables here

    print(level)
    print(gravity)
    print(title)
    print(is_boss_level)
--- solution
extends Node

func _ready():
    # declare the four typed variables here
    var level: int = 4
    var gravity: float = 9.8
    var title: String = "Cave"
    var is_boss_level := true
    print(level)
    print(gravity)
    print(title)
    print(is_boss_level)
--- checks
output:
    4
    9.8
    Cave
    true
source: var\s+level\s*(:\s*int\s*=|:=) => Give level a type hint, e.g. var level: int = 4
source: var\s+gravity\s*(:\s*float\s*=|:=) => Give gravity a type hint, e.g. var gravity: float = 9.8
source: var\s+title\s*(:\s*String\s*=|:=) => Give title a type hint, e.g. var title: String = "Cave"
source: var\s+is_boss_level\s*(:\s*bool\s*=|:=) => Give is_boss_level a type hint, e.g. var is_boss_level: bool = true
--- hints
- The pattern is `var name: Type = value`.
- `bool` values are written `true` or `false`, with no quotes.

=== u1-math | Doing math | 1
--- body
### Arithmetic operators

| Operator | Meaning | Example | Result |
|---|---|---|---|
| `+` | add | `7 + 2` | `9` |
| `-` | subtract | `7 - 2` | `5` |
| `*` | multiply | `7 * 2` | `14` |
| `/` | divide | `7 / 2` | `3` |
| `%` | remainder | `7 % 2` | `1` |
| `**` | power | `2 ** 3` | `8` |

### The integer division trap

Look at `7 / 2` again. When **both** sides are `int`, GDScript does **integer division** and throws away the remainder. If either side is a `float`, you get a float:

```gdscript
print(7 / 2)      # 3
print(7 / 2.0)    # 3.5
print(float(7) / 2)  # 3.5
```

`float(x)` converts a value to a float. `int(x)` converts to an int (cutting off decimals).

Normal math precedence applies: `*`, `/`, `%` happen before `+` and `-`. Use parentheses to be explicit: `(a + b) / 2`.

### Your task

A player scored `7`, `8`, `10` and `6` in four rounds. Compute the **average** and print `Average: ` followed by the value. The correct result is `7.75`.

Use the four variables provided. The starter code prints `7`, because `/ 4` with ints throws the `.75` away. Fix it so you get a float.
--- starter
extends Node

func _ready():
    var a := 7
    var b := 8
    var c := 10
    var d := 6
    var average = (a + b + c + d) / 4
    print("Average: ", average)
--- solution
extends Node

func _ready():
    var a := 7
    var b := 8
    var c := 10
    var d := 6
    var average = (a + b + c + d) / 4.0
    print("Average: ", average)
--- checks
output: Average: 7.75
--- hints
- `(a + b + c + d) / 4` is `31 / 4`, which is `7` with integer division.
- Divide by `4.0` instead, or wrap the sum in `float(...)`.

=== u1-strings | Building strings | 2
--- body
### Joining text

`+` joins two Strings together:

```gdscript
var first = "Ada"
print("Hi " + first + "!")   # Hi Ada!
```

But `+` refuses to mix a String with a number:

```gdscript
print("Lives: " + 3)        # Error: Invalid operands "String" and "int"
print("Lives: " + str(3))   # OK: str() turns anything into a String
```

### Format strings

Gluing pieces with `+` gets messy. A **format string** uses placeholders that get filled from an array with `%`:

```gdscript
var msg = "%s has %d lives" % ["Ada", 3]
print(msg)   # Ada has 3 lives
```

| Placeholder | Inserts |
|---|---|
| `%s` | anything, as text |
| `%d` | an integer |
| `%.2f` | a float with 2 decimals |

```gdscript
print("Time: %.1f s" % 12.345)   # Time: 12.3 s
```

With a single value you don't need the `[ ]`.

### Your task

Using the variables provided, print **one** format string that produces:

```
Ada has 3 lives and 120 coins (time 45.68 s)
```

Use `%s` for the name, `%d` for the ints, and `%.2f` for the time.
--- starter
extends Node

func _ready():
    var hero := "Ada"
    var lives := 3
    var coins := 120
    var time := 45.678
    # print the sentence with a format string
--- solution
extends Node

func _ready():
    var hero := "Ada"
    var lives := 3
    var coins := 120
    var time := 45.678
    # print the sentence with a format string
    print("%s has %d lives and %d coins (time %.2f s)" % [hero, lives, coins, time])
--- checks
output: Ada has 3 lives and 120 coins (time 45.68 s)
source: %\.2f => Use %.2f to show the time with two decimals.
source: %\s*\[ => Fill the placeholders with % [ ... ].
--- hints
- Write the sentence once with placeholders, then put the four variables in an array after `%`.
- The order in the array must match the order of the placeholders.

=== u1-receipt | Challenge: Shop receipt | 3 | challenge
--- body
### Put it all together

A shop sells **3 health potions at 12.5 gold each** and **2 arrows bundles at 4 gold each**. There's **8% sales tax** on the subtotal.

Print exactly this receipt:

```
Potions: 37.50
Arrows: 8.00
Subtotal: 45.50
Tax: 3.64
Total: 49.14
```

Rules:
- Store the prices and quantities in variables, and **calculate** every number. Don't type `37.50` and friends by hand.
- Every amount is shown with 2 decimals (`%.2f`).
--- starter
extends Node

func _ready():
    var potion_price := 12.5
    var potion_count := 3
    var arrow_price := 4.0
    var arrow_count := 2
    var tax_rate := 0.08
    # calculate and print the receipt
--- solution
extends Node

func _ready():
    var potion_price := 12.5
    var potion_count := 3
    var arrow_price := 4.0
    var arrow_count := 2
    var tax_rate := 0.08
    # calculate and print the receipt
    var potions := potion_price * potion_count
    var arrows := arrow_price * arrow_count
    var subtotal := potions + arrows
    var tax := subtotal * tax_rate
    var total := subtotal + tax
    print("Potions: %.2f" % potions)
    print("Arrows: %.2f" % arrows)
    print("Subtotal: %.2f" % subtotal)
    print("Tax: %.2f" % tax)
    print("Total: %.2f" % total)
--- checks
output:
    Potions: 37.50
    Arrows: 8.00
    Subtotal: 45.50
    Tax: 3.64
    Total: 49.14
nosource: 37\.5|45\.5|49\.14|3\.64 => Calculate the amounts instead of typing them in.
--- hints
- Make a variable for each line: `var potions := potion_price * potion_count`, and so on.
- Tax is `subtotal * tax_rate`. Total is `subtotal + tax`.
- `print("Tax: %.2f" % tax)` prints with two decimals.
