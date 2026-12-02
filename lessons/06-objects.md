# Objects the Godot way
@id u6
@blurb Classes, constructors, inheritance, enums, signals, vectors and drawing.

Godot is object-oriented from top to bottom: every node is an object, and every script is a class. This unit teaches you to design your own.

=== u6-classes | Classes | 2
--- body
### Blueprints for objects

A **class** bundles data (member variables) with behavior (functions, called **methods**). In Godot, every script file *is* a class. You can also declare **inner classes** inside a script:

```gdscript
extends Node

class Coin:
    var value := 1
    var collected := false

    func collect() -> int:
        collected = true
        return value

func _ready():
    var c = Coin.new()     # create an instance
    c.value = 5
    print(c.collect())     # 5
    print(c.collected)     # true
```

- `ClassName.new()` creates a new **instance**.
- Each instance has its **own copy** of the member variables.
- Inside a method, members are available directly by name (or as `self.value`).

### Your task

Create a class `Counter` with:

- a member `count` starting at `0`
- `increment()` adds 1 to `count`
- `add(n)` adds `n` to `count`
- `reset()` sets `count` back to `0`

Then write `make_counter(start)` (in the main script, not in the class) that creates a `Counter`, adds `start` to it, and returns it.
--- starter
extends Node

# declare class Counter here

func _ready():
    var c = make_counter(5)
    c.increment()
    print(c.count)

func make_counter(start):
    return null
--- solution
extends Node

class Counter:
    var count := 0

    func increment():
        count += 1

    func add(n):
        count += n

    func reset():
        count = 0

func _ready():
    var c = make_counter(5)
    c.increment()
    print(c.count)

func make_counter(start):
    var c = Counter.new()
    c.add(start)
    return c
--- checks
run: var c = Counter.new(); c.increment(); c.increment(); return c.count => 2
run: var c = Counter.new(); c.add(10); c.reset(); return c.count => 0
run: var a = Counter.new(); var b = Counter.new(); a.add(3); return [a.count, b.count] => [3, 0]
run: return make_counter(5).count => 5
--- hints
- `class Counter:` goes at the top level of the script, with its members indented inside.
- In `make_counter`: `var c = Counter.new()`, then `c.add(start)` and `return c`.

=== u6-init | Constructors and _to_string | 2
--- body
### Setting up an object

`_init()` is the **constructor**: Godot calls it from `.new()`, passing along the arguments:

```gdscript
class Enemy:
    var name: String
    var hp: int

    func _init(p_name: String, p_hp: int):
        name = p_name
        hp = p_hp

var slime = Enemy.new("Slime", 12)
```

The `p_` prefix is a common Godot convention to avoid clashing with member names. You could also write `self.name = name`.

### Printing objects nicely

Printing an object shows something like `<RefCounted#123>`. Define `_to_string()` to control what `print()` and `str()` show:

```gdscript
func _to_string() -> String:
    return "%s (%d hp)" % [name, hp]
```

### Your task

Build a class `Enemy` with:

- `_init(p_name, p_hp)` that stores `name` and `hp`
- `take_damage(amount)` lowers `hp`, never below 0
- `is_dead()` returns `true` when `hp` is 0
- `_to_string()` returns `"Slime [12 hp]"` style text, or `"Slime [defeated]"` when dead
--- starter
extends Node

class Enemy:
    var name := ""
    var hp := 0

func _ready():
    var e = Enemy.new("Slime", 12)
    print(e)
    e.take_damage(20)
    print(e)
--- solution
extends Node

class Enemy:
    var name := ""
    var hp := 0

    func _init(p_name: String, p_hp: int):
        name = p_name
        hp = p_hp

    func take_damage(amount: int) -> void:
        hp = max(hp - amount, 0)

    func is_dead() -> bool:
        return hp == 0

    func _to_string() -> String:
        if is_dead():
            return "%s [defeated]" % name
        return "%s [%d hp]" % [name, hp]

func _ready():
    var e = Enemy.new("Slime", 12)
    print(e)
    e.take_damage(20)
    print(e)
--- checks
output:
    Slime [12 hp]
    Slime [defeated]
run: var e = Enemy.new("Orc", 30); e.take_damage(7); return e.hp => 23
run: var e = Enemy.new("Orc", 5); e.take_damage(9); return [e.hp, e.is_dead()] => [0, true]
run: return str(Enemy.new("Bat", 3)) => "Bat [3 hp]"
--- hints
- `func _init(p_name, p_hp):` with `name = p_name` and `hp = p_hp` inside.
- `max(hp - amount, 0)` keeps hp from going negative.
- `_to_string()` must **return** the text, not print it.

=== u6-inheritance | Inheritance | 3
--- body
### Building on another class

`extends` makes a class inherit everything from a parent class, and lets it add or **override** behavior:

```gdscript
class Enemy:
    var hp := 10
    func take_damage(amount):
        hp -= amount
    func describe():
        return "an enemy"

class Boss extends Enemy:
    func describe():                 # override
        return "a BOSS, " + super()  # super() calls the parent's version
```

- `super()` inside a method calls the parent's method with the same name. `super.other()` calls a different parent method.
- In `_init`, call `super(args)` to run the parent's constructor first.
- `is` checks the class: `boss is Enemy` is `true`, because a Boss *is an* Enemy.

This is exactly how your scripts relate to Godot: `extends Node2D` means your script *is a* Node2D with extra behavior.

### Your task

`Enemy` is done for you. Create `class Boss extends Enemy` that:

- takes `(p_name, p_hp, p_armor)` in `_init`, calls `super(p_name, p_hp)` and stores `armor`
- overrides `take_damage(amount)` so armor absorbs damage first: real damage is `max(amount - armor, 1)` (a hit always does at least 1). Then call the parent's `take_damage` with that real damage.
- overrides `title()` to return `"Boss " + super()`
--- starter
extends Node

class Enemy:
    var name := ""
    var hp := 0

    func _init(p_name, p_hp):
        name = p_name
        hp = p_hp

    func take_damage(amount):
        hp = max(hp - amount, 0)

    func title():
        return name

# write class Boss extends Enemy here

func _ready():
    var b = Boss.new("Dragon", 100, 8)
    b.take_damage(20)
    print(b.title(), " has ", b.hp, " hp")
--- solution
extends Node

class Enemy:
    var name := ""
    var hp := 0

    func _init(p_name, p_hp):
        name = p_name
        hp = p_hp

    func take_damage(amount):
        hp = max(hp - amount, 0)

    func title():
        return name

class Boss extends Enemy:
    var armor := 0

    func _init(p_name, p_hp, p_armor):
        super(p_name, p_hp)
        armor = p_armor

    func take_damage(amount):
        super.take_damage(max(amount - armor, 1))

    func title():
        return "Boss " + super()

func _ready():
    var b = Boss.new("Dragon", 100, 8)
    b.take_damage(20)
    print(b.title(), " has ", b.hp, " hp")
--- checks
output: Boss Dragon has 88 hp
run: var b = Boss.new("Rat King", 10, 5); b.take_damage(3); return b.hp => 9
run: var b = Boss.new("X", 10, 0); return b is Enemy => true
run: var e = Enemy.new("Imp", 10); e.take_damage(3); return e.hp => 7
source: class\s+Boss\s+extends\s+Enemy => Declare class Boss extends Enemy.
source: super\s*\. *take_damage|super\s*\( => Reuse the parent's code with super.
--- hints
- Inside Boss's `_init`, the first line is `super(p_name, p_hp)`.
- `super.take_damage(max(amount - armor, 1))` reuses the parent's clamping logic.

=== u6-enums | Enums and state machines | 3
--- body
### Named constants

An **enum** gives names to a set of integer constants:

```gdscript
enum State { IDLE, WALK, JUMP }   # IDLE = 0, WALK = 1, JUMP = 2

var state: State = State.IDLE
```

Enums make code readable (`State.JUMP` instead of a mysterious `2`) and are the backbone of **state machines**, one of the most useful patterns in game programming. A character is always in exactly one state, and events move it to another:

```gdscript
func on_jump_pressed():
    match state:
        State.IDLE, State.WALK:
            state = State.JUMP
        State.JUMP:
            pass   # can't double-jump
```

`State.keys()` returns the names as an array, which is handy for debugging: `State.keys()[state]` is `"JUMP"`.

### Your task

A traffic light cycles **GREEN → YELLOW → RED → GREEN**.

- `next_light(light)` returns the next state.
- `can_go(light)` returns `true` only on `GREEN`.
- `light_name(light)` returns the name as a String, e.g. `"YELLOW"`.
--- starter
extends Node

enum Light { GREEN, YELLOW, RED }

func _ready():
    var l = Light.GREEN
    for i in 4:
        print(light_name(l), " ", can_go(l))
        l = next_light(l)

func next_light(light):
    return light

func can_go(light):
    return true

func light_name(light):
    return ""
--- solution
extends Node

enum Light { GREEN, YELLOW, RED }

func _ready():
    var l = Light.GREEN
    for i in 4:
        print(light_name(l), " ", can_go(l))
        l = next_light(l)

func next_light(light):
    match light:
        Light.GREEN:
            return Light.YELLOW
        Light.YELLOW:
            return Light.RED
        _:
            return Light.GREEN

func can_go(light):
    return light == Light.GREEN

func light_name(light):
    return Light.keys()[light]
--- checks
output:
    GREEN true
    YELLOW false
    RED false
    GREEN true
expect: next_light(Light.GREEN) => Light.YELLOW
expect: next_light(Light.RED) => Light.GREEN
expect: can_go(Light.RED) => false
expect: light_name(Light.YELLOW) => "YELLOW"
--- hints
- Use `match light:` with patterns `Light.GREEN:` and so on.
- `Light.keys()[light]` turns the number back into its name.

=== u6-signals | Signals | 3
--- body
### Telling others something happened

**Signals** are Godot's way for an object to announce an event without knowing who's listening. That keeps your code loosely coupled. A health bar shouldn't need to know about the player's internals.

```gdscript
class Health:
    signal died
    signal changed(new_hp)

    var hp := 10

    func damage(n):
        hp -= n
        changed.emit(hp)
        if hp <= 0:
            died.emit()
```

Anyone can **connect** a function (a `Callable`) to a signal:

```gdscript
var h = Health.new()
h.changed.connect(func(v): print("HP is now ", v))
h.died.connect(_on_died)     # a method of this script
h.damage(4)                  # prints "HP is now 6"
```

When a signal is **emitted**, every connected function runs, in the order they were connected.

### Your task

Complete `class Health`:

- signals `changed(new_hp)` and `died`
- `damage(n)`: lowers `hp` (not below 0), emits `changed` with the new hp, and emits `died` **only once**: the first time hp reaches 0. Hitting an already-dead target must not emit `died` again.

Then in `_ready`, connect `died` to the provided `_on_died` method.
--- starter
extends Node

class Health:
    var hp := 10
    var dead := false

    func damage(n):
        hp -= n

func _ready():
    var h = Health.new()
    h.changed.connect(func(v): print("hp: ", v))
    # connect died to _on_died here
    h.damage(4)
    h.damage(10)
    h.damage(1)

func _on_died():
    print("Game over")
--- solution
extends Node

class Health:
    signal changed(new_hp)
    signal died

    var hp := 10
    var dead := false

    func damage(n):
        hp = max(hp - n, 0)
        changed.emit(hp)
        if hp == 0 and not dead:
            dead = true
            died.emit()

func _ready():
    var h = Health.new()
    h.changed.connect(func(v): print("hp: ", v))
    # connect died to _on_died here
    h.died.connect(_on_died)
    h.damage(4)
    h.damage(10)
    h.damage(1)

func _on_died():
    print("Game over")
--- checks
output:
    hp: 6
    hp: 0
    Game over
    hp: 0
run: var h = Health.new(); var log = []; h.died.connect(func(): log.append("died")); h.damage(99); h.damage(1); return log => ["died"]
run: var h = Health.new(); var seen = []; h.changed.connect(func(v): seen.append(v)); h.damage(3); h.damage(3); return seen => [7, 4]
--- hints
- Declare the signals inside the class: `signal changed(new_hp)` and `signal died`.
- Use the `dead` flag so `died` is emitted only the first time.
- To connect: `h.died.connect(_on_died)`. Note there are no parentheses after `_on_died`, because you're passing the function, not calling it.

=== u6-vectors | Vector2 | 3
--- body
### Positions and directions

Godot uses `Vector2` for anything 2D: positions, velocities, directions, sizes.

```gdscript
var pos = Vector2(100, 50)
var vel = Vector2(3, -4)
pos += vel                 # move: (103.0, 46.0)
print(vel.length())        # 5.0, the speed
print(vel.normalized())    # (0.6, -0.8), same direction with length 1
```

| Tool | Gives |
|---|---|
| `a + b`, `a - b`, `v * 2.0` | vector math |
| `a.distance_to(b)` | distance between two points |
| `a.direction_to(b)` | unit vector pointing from `a` to `b` |
| `v.length()` | magnitude |
| `v.normalized()` | length-1 version (or zero) |
| `Vector2.ZERO`, `Vector2.UP` (0, -1)... | handy constants |

> In Godot, **y grows downward**: `Vector2.UP` is `(0, -1)`.

Movement in a game usually looks like `position += direction * speed * delta`.

### Your task

- `step_toward(pos, target, speed)` returns the new position after moving `pos` toward `target` by `speed` units. **Don't overshoot**: if the target is closer than `speed`, return `target`.
- `in_range(a, b, radius)` returns `true` if the points are within `radius` of each other (inclusive).
--- starter
extends Node

func _ready():
    print(step_toward(Vector2(0, 0), Vector2(10, 0), 3))
    print(in_range(Vector2(0, 0), Vector2(3, 4), 5))

func step_toward(pos: Vector2, target: Vector2, speed: float) -> Vector2:
    return pos

func in_range(a: Vector2, b: Vector2, radius: float) -> bool:
    return false
--- solution
extends Node

func _ready():
    print(step_toward(Vector2(0, 0), Vector2(10, 0), 3))
    print(in_range(Vector2(0, 0), Vector2(3, 4), 5))

func step_toward(pos: Vector2, target: Vector2, speed: float) -> Vector2:
    if pos.distance_to(target) <= speed:
        return target
    return pos + pos.direction_to(target) * speed

func in_range(a: Vector2, b: Vector2, radius: float) -> bool:
    return a.distance_to(b) <= radius
--- checks
expect: step_toward(Vector2(0, 0), Vector2(10, 0), 3) => Vector2(3, 0)
expect: step_toward(Vector2(0, 0), Vector2(0, 2), 3) => Vector2(0, 2)
expect: step_toward(Vector2(0, 0), Vector2(30, 40), 5) => Vector2(3, 4)
expect: in_range(Vector2(0, 0), Vector2(3, 4), 5) => true
expect: in_range(Vector2(0, 0), Vector2(3, 4), 4.9) => false
nosource: move_toward => Build it from direction_to and distance_to (move_toward would do it for you!).
--- hints
- First check `pos.distance_to(target) <= speed`. If so, return `target`.
- Otherwise `pos + pos.direction_to(target) * speed`.

=== u6-drawing | Drawing and _process | 3 | canvas
--- body
### Your first moving picture

A script that `extends Node2D` can draw. Godot calls these for you:

- `_draw()` whenever the node needs repainting. Draw with `draw_circle`, `draw_rect`, `draw_line` and friends.
- `_process(delta)` every frame. `delta` is the seconds since the last frame (about `0.016` at 60 FPS).

Godot **remembers** what `_draw()` drew. Call `queue_redraw()` when something changes so it runs again.

```gdscript
extends Node2D

var pos := Vector2(50, 50)

func _process(delta):
    pos.x += 100 * delta        # 100 pixels per second
    queue_redraw()

func _draw():
    draw_circle(pos, 20, Color.TOMATO)
```

Press **Run** and look at the **Canvas** tab. The canvas here is `480 × 320`. Click it to focus it, then press **Stop** when you're done.

| Call | Draws |
|---|---|
| `draw_circle(center, radius, color)` | filled circle |
| `draw_rect(Rect2(x, y, w, h), color, filled = true)` | rectangle |
| `draw_line(from, to, color, width)` | line |
| `draw_string(ThemeDB.fallback_font, pos, text)` | text |

### Your task: a bouncing ball

The ball moves by `velocity * delta` every frame. Write `bounce(pos, vel, radius, size)`. It returns the **new velocity**: flip `vel.x` if the ball touches the left or right wall, and flip `vel.y` if it touches the top or bottom. "Touches" means `pos.x - radius <= 0`, or `pos.x + radius >= size.x`, and likewise for y.

Only flip when the ball is moving **toward** that wall, so it can't get stuck jittering inside one.
--- starter
extends Node2D

const RADIUS := 16.0
var pos := Vector2(80, 60)
var vel := Vector2(180, 140)

func _process(delta):
    pos += vel * delta
    vel = bounce(pos, vel, RADIUS, Vector2(480, 320))
    queue_redraw()

func _draw():
    draw_rect(Rect2(0, 0, 480, 320), Color("#14262c"))
    draw_circle(pos, RADIUS, Color.GOLD)

func bounce(pos: Vector2, vel: Vector2, radius: float, size: Vector2) -> Vector2:
    return vel
--- solution
extends Node2D

const RADIUS := 16.0
var pos := Vector2(80, 60)
var vel := Vector2(180, 140)

func _process(delta):
    pos += vel * delta
    vel = bounce(pos, vel, RADIUS, Vector2(480, 320))
    queue_redraw()

func _draw():
    draw_rect(Rect2(0, 0, 480, 320), Color("#14262c"))
    draw_circle(pos, RADIUS, Color.GOLD)

func bounce(pos: Vector2, vel: Vector2, radius: float, size: Vector2) -> Vector2:
    if (pos.x - radius <= 0 and vel.x < 0) or (pos.x + radius >= size.x and vel.x > 0):
        vel.x = -vel.x
    if (pos.y - radius <= 0 and vel.y < 0) or (pos.y + radius >= size.y and vel.y > 0):
        vel.y = -vel.y
    return vel
--- checks
expect: bounce(Vector2(100, 100), Vector2(5, 5), 10, Vector2(480, 320)) => Vector2(5, 5)
expect: bounce(Vector2(475, 100), Vector2(5, 5), 10, Vector2(480, 320)) => Vector2(-5, 5)
expect: bounce(Vector2(5, 100), Vector2(-5, 5), 10, Vector2(480, 320)) => Vector2(5, 5)
expect: bounce(Vector2(5, 100), Vector2(5, 5), 10, Vector2(480, 320)) => Vector2(5, 5)
expect: bounce(Vector2(100, 315), Vector2(5, 5), 10, Vector2(480, 320)) => Vector2(5, -5)
expect: bounce(Vector2(2, 2), Vector2(-3, -3), 10, Vector2(480, 320)) => Vector2(3, 3)
--- hints
- You can change a copy's component directly: `vel.x = -vel.x`.
- Left wall: `pos.x - radius <= 0 and vel.x < 0`. Right wall: `pos.x + radius >= size.x and vel.x > 0`.

=== u6-inventory | Challenge: Inventory component | 4 | challenge
--- body
### A reusable game system

Design a reusable `Inventory` class like one you'd use in a real game.

- `_init(p_capacity)` sets the maximum number of **slots**. Each distinct item takes one slot, no matter the quantity.
- signal `item_added(item, total)` emits after a successful add, with the new total for that item.
- signal `full` emits when an add fails because there's no free slot.
- `add(item, qty = 1) -> bool`: adding more of an item you already have always works. A new item needs a free slot. Return whether it worked.
- `remove(item, qty = 1) -> bool`: fails (returns `false`, changes nothing) if you don't have enough. Remove the slot when the quantity reaches 0.
- `count(item) -> int` and `slots_used() -> int`.
- static func `from_dict(d, capacity) -> Inventory` builds an inventory from a dictionary. Use `Inventory.new(...)` inside it.

> A `static func` belongs to the class itself, not to an instance: call it as `Inventory.from_dict(...)`.
--- starter
extends Node

class Inventory:
    var capacity := 0
    var items := {}

func _ready():
    var inv = Inventory.new(2)
    inv.item_added.connect(func(item, total): print("+", item, " (", total, ")"))
    inv.full.connect(func(): print("Inventory full!"))
    inv.add("sword")
    inv.add("potion", 3)
    inv.add("shield")
    inv.add("potion")
--- solution
extends Node

class Inventory:
    signal item_added(item, total)
    signal full

    var capacity := 0
    var items := {}

    func _init(p_capacity: int):
        capacity = p_capacity

    func add(item: String, qty: int = 1) -> bool:
        if not items.has(item) and items.size() >= capacity:
            full.emit()
            return false
        items[item] = items.get(item, 0) + qty
        item_added.emit(item, items[item])
        return true

    func remove(item: String, qty: int = 1) -> bool:
        if count(item) < qty:
            return false
        items[item] -= qty
        if items[item] == 0:
            items.erase(item)
        return true

    func count(item: String) -> int:
        return items.get(item, 0)

    func slots_used() -> int:
        return items.size()

    static func from_dict(d: Dictionary, p_capacity: int) -> Inventory:
        var inv = Inventory.new(p_capacity)
        for key in d:
            inv.add(key, d[key])
        return inv

func _ready():
    var inv = Inventory.new(2)
    inv.item_added.connect(func(item, total): print("+", item, " (", total, ")"))
    inv.full.connect(func(): print("Inventory full!"))
    inv.add("sword")
    inv.add("potion", 3)
    inv.add("shield")
    inv.add("potion")
--- checks
output:
    +sword (1)
    +potion (3)
    Inventory full!
    +potion (4)
run: var i = Inventory.new(1); return [i.add("a"), i.add("b"), i.add("a", 4), i.count("a")] => [true, false, true, 5]
run: var i = Inventory.new(3); i.add("a", 2); return [i.remove("a", 3), i.count("a"), i.remove("a", 2), i.slots_used()] => [false, 2, true, 0]
run: var i = Inventory.from_dict({"gem": 2, "ore": 5}, 4); return [i.count("ore"), i.slots_used(), i.capacity] => [5, 2, 4]
--- hints
- A new item fails when `not items.has(item) and items.size() >= capacity`.
- `remove` can reuse `count(item) < qty` to check first.
- The static function makes a fresh `Inventory.new(p_capacity)` and calls `add` for each key.
