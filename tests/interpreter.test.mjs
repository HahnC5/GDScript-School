import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript, outputText } from "../src/gd/index.js";

// Dedent a template literal so GDScript can be written inline.
function gd(strings, ...vals) {
  let s = strings.reduce((a, str, i) => a + str + (i < vals.length ? vals[i] : ""), "");
  s = s.replace(/^\n/, "");
  const lines = s.split("\n");
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(ind)).join("\n");
}

function out(src) {
  const r = runScript(src, { seed: 42, maxSteps: 2_000_000 });
  if (r.error) throw new Error(r.error.format() + (r.error.internal ? "\n" + r.error.internal.stack : ""));
  return outputText(r.output);
}

function err(src) {
  const r = runScript(src, { seed: 42, maxSteps: 200_000 });
  assert.ok(r.error, "expected an error but the script ran: " + outputText(r.output));
  return r.error.format();
}

const ready = (body) => "func _ready():\n" + body.split("\n").map((l) => "    " + l).join("\n") + "\n";

test("printing basics", () => {
  assert.equal(out(ready('print("hi")')), "hi");
  assert.equal(out(ready('print("a", 1, true, null)')), "a1true<null>");
  assert.equal(out(ready('prints("a", 1, 2.5)')), "a 1 2.5");
  assert.equal(out(ready("print(1.0, \" \", 2.50, \" \", -0.5)")), "1.0 2.5 -0.5");
  assert.equal(out(ready('print([1, "a", 2.0], {"k": [1]})')), '[1, "a", 2.0]{ "k": [1] }');
  assert.equal(out(ready("print({})")), "{  }");
});

test("int and float arithmetic", () => {
  assert.equal(out(ready("print(7 / 2, ' ', -7 / 2, ' ', 7 % 3, ' ', -7 % 3)")), "3 -3 1 -1");
  assert.equal(out(ready("print(7 / 2.0, ' ', 2 ** 8, ' ', 2.0 ** 0.5)")), "3.5 256 1.4142135623731");
  assert.equal(out(ready("print(-2 ** 2)")), "-4");
  assert.equal(out(ready("print(1 + 2 * 3 - 4 / 2)")), "5");
  assert.equal(out(ready("print(5 & 3, 5 | 3, 5 ^ 3, 1 << 4, 256 >> 2, ~0)")), "1761664-1");
  assert.match(err(ready("print(1 / 0)")), /Division by zero/);
  assert.equal(out(ready("print(1.0 / 0)")), "inf");
});

test("variables, typing and inference", () => {
  assert.equal(out(ready("var x: float = 3\nprint(x)")), "3.0");
  assert.equal(out(ready("var x: int = 3.9\nprint(x)")), "3");
  assert.equal(out(ready("var x := 5\nx += 2.5\nprint(x)")), "7");
  assert.match(err(ready('var x: int = "no"')), /Trying to assign value of type "String"/);
  assert.match(err(ready('var x := 1\nx = "s"')), /Trying to assign/);
  assert.match(err(ready("var x = 1\nvar x = 2")), /already a variable named "x"/);
  assert.match(err(ready("const A = 1\nA = 2")), /constant/);
  assert.match(err(ready("var x := null")), /Cannot infer/);
});

test("strings and formatting", () => {
  assert.equal(out(ready('print("%s is %d years" % ["Ann", 30])')), "Ann is 30 years");
  assert.equal(out(ready('print("%.2f|%5d|%-4s|%03d" % [3.14159, 42, "ab", 7])')), "3.14|   42|ab  |007");
  assert.equal(out(ready('print("{a} and {b}".format({"a": 1, "b": "x"}))')), "1 and x");
  assert.equal(out(ready('print("Hello".substr(1, 3), "abc".to_upper(), "a,b,,c".split(","), "  x ".strip_edges())')), 'ellABC["a", "b", "", "c"]x');
  assert.equal(out(ready('var s = "racecar"\nprint(s.reverse() == s, " ", s.length(), " ", s[0], s[-1])')), "true 7 rr");
  assert.equal(out(ready('print(", ".join(["a", "b"]), "abc".find("c"), "hello".count("l"))')), "a, b22");
  assert.match(err(ready('print("Score: " + 5)')), /Use str\(\)/);
  assert.match(err(ready('print("%d %d" % [1])')), /not enough arguments/);
  assert.equal(out(ready('print("ab" in "cabd", "x" not in "abc")')), "truetrue");
});

test("control flow", () => {
  const src = ready(gd`
    var total = 0
    for i in range(10):
        if i == 7:
            break
        elif i % 2 == 0:
            continue
        else:
            total += i
    print(total)
    var n = 3
    while n > 0:
        n -= 1
    print(n)
    for c in "ab":
        print(c)
    for i in 3:
        print(i)
    for i in range(10, 0, -4):
        print(i)
  `);
  assert.equal(out(src), "9\n0\na\nb\n0\n1\n2\n10\n6\n2");
});

test("single-line suites and ternary", () => {
  assert.equal(out(ready("if true: print(\"yes\")\nvar x = 5 if false else 6\nprint(x)")), "yes\n6");
});

test("match statement", () => {
  const src = gd`
    func kind(v):
        match v:
            0:
                return "zero"
            1, 2, 3:
                return "small"
            "hi":
                return "greeting"
            [var a, var b]:
                return "pair %s %s" % [a, b]
            {"type": "enemy", ..}:
                return "enemy"
            var x when x is int and x < 0:
                return "negative"
            _:
                return "other"

    func _ready():
        for v in [0, 2, "hi", [1, 2], {"type": "enemy", "hp": 3}, -5, 99, 1.0]:
            print(kind(v))
  `;
  assert.equal(out(src), "zero\nsmall\ngreeting\npair 1 2\nenemy\nnegative\nother\nother");
});

test("functions, defaults, recursion and static typing", () => {
  const src = gd`
    func greet(name: String, excited := false) -> String:
        return "Hi " + name + ("!" if excited else ".")

    func fact(n: int) -> int:
        if n <= 1:
            return 1
        return n * fact(n - 1)

    func _ready():
        print(greet("Ann"))
        print(greet("Bo", true))
        print(fact(10))
  `;
  assert.equal(out(src), "Hi Ann.\nHi Bo!\n3628800");
  assert.match(err("func f(a):\n    pass\nfunc _ready():\n    f()"), /Too few arguments/);
  assert.match(err("func f(a: int):\n    pass\nfunc _ready():\n    f(\"x\")"), /Cannot convert argument 1 from String to int/);
  assert.match(err("func f() -> int:\n    pass\nfunc _ready():\n    f()"), /without a return/);
  assert.match(err("func f():\n    f()\nfunc _ready():\n    f()"), /Stack overflow/);
});

test("arrays", () => {
  const src = ready(gd`
    var a = [5, 3, 8]
    a.append(1)
    a.sort()
    print(a, a.size(), a.has(8), a.find(8), a.max(), a.min())
    a.reverse()
    print(a.slice(1, 3), a.pop_back(), a.pop_front(), a)
    print([1, 2, 3].map(func(x): return x * x), [1, 2, 3, 4].filter(func(x): return x > 2))
    print([1, 2, 3].reduce(func(acc, x): return acc + x, 0), [1, 2, 3].reduce(func(acc, x): return acc + x))
    var b = a
    b.append(99)
    print(a)
    var c = a.duplicate()
    c.append(100)
    print(a.size(), c.size())
    var words = ["pear", "fig", "apple"]
    words.sort_custom(func(x, y): return x.length() < y.length())
    print(words)
    print([1, 2] + [3], [[1, 2], [3]][1][0], [0, 1, 2][-1])
  `);
  assert.equal(out(src), "[1, 3, 5, 8]4true381\n[5, 3]18[5, 3]\n[1, 4, 9][3, 4]\n66\n[5, 3, 99]\n34\n[\"fig\", \"pear\", \"apple\"]\n[1, 2, 3]32");
  assert.match(err(ready("var a = []\nprint(a[0])")), /Out of bounds/);
  assert.match(err(ready("var a = [1]\na.length()")), /Use .size\(\)/);
});

test("dictionaries", () => {
  const src = ready(gd`
    var inv = {"sword": 1, "potion": 3}
    inv["shield"] = 1
    inv.potion -= 1
    print(inv, inv.size(), inv.has("sword"), inv.get("bow", 0))
    for item in inv:
        print(item, "=", inv[item])
    inv.erase("sword")
    print(inv.keys(), inv.values())
    var lua = {hp = 10, name = "orc"}
    print(lua.hp, lua["name"])
    var counts = {}
    for ch in "banana":
        counts[ch] = counts.get(ch, 0) + 1
    print(counts)
  `);
  assert.equal(out(src), '{ "sword": 1, "potion": 2, "shield": 1 }3true0\nsword=1\npotion=2\nshield=1\n["potion", "shield"][2, 1]\n10orc\n{ "b": 1, "a": 3, "n": 2 }');
  assert.match(err(ready('var d = {}\nprint(d["x"])')), /key "x"/);
});

test("classes, inheritance, super and _to_string", () => {
  const src = gd`
    class Animal:
        var name: String
        var sound := "..."
        func _init(n: String):
            name = n
        func speak() -> String:
            return name + " says " + sound
        func _to_string():
            return "<" + name + ">"

    class Dog extends Animal:
        func _init(n: String):
            super(n)
            sound = "woof"
        func speak() -> String:
            return super() + "!"

    func _ready():
        var d = Dog.new("Rex")
        print(d.speak())
        print(d)
        print(d is Animal, d is Dog, Animal.new("x") is Dog)
        print(d.name)
  `;
  assert.equal(out(src), "Rex says woof!\n<Rex>\ntruetruefalse\nRex");
  assert.match(err("class A:\n    var x = 1\nfunc _ready():\n    var a = A.new()\n    print(a.y)"), /Invalid access to property or key "y"/);
  assert.match(err("class A:\n    var x = 1\nfunc _ready():\n    var a = A.new()\n    a.nope()"), /Nonexistent function "nope"/);
  assert.match(err("class A:\n    var x = 1\nfunc _ready():\n    var a = A()"), /A.new/);
});

test("implicit parent _init, static functions and static vars", () => {
  const src = gd`
    class Base:
        static var count := 0
        func _init():
            count += 1
            print("base init")
        static func make() -> Base:
            return Base.new()

    class Child extends Base:
        func _init():
            print("child init")

    func _ready():
        Child.new()
        Base.make()
        print(Base.count)
  `;
  assert.equal(out(src), "base init\nchild init\nbase init\n2");
});

test("setters and getters", () => {
  const src = gd`
    class Player:
        var hp: int = 100:
            set(value):
                hp = clamp(value, 0, 100)
            get:
                return hp

    func _ready():
        var p = Player.new()
        p.hp -= 150
        print(p.hp)
        p.hp = 500
        print(p.hp)
  `;
  assert.equal(out(src), "0\n100");
});

test("enums and constants", () => {
  const src = gd`
    enum State { IDLE, WALK, RUN = 10, JUMP }
    enum { RED, GREEN }
    const SPEED := 2.5
    var s: State = State.WALK

    func _ready():
        print(State.IDLE, State.RUN, State.JUMP, GREEN, SPEED, s)
        print(State.keys())
        match s:
            State.WALK:
                print("walking")
  `;
  assert.equal(out(src), "0101112.51\n[\"IDLE\", \"WALK\", \"RUN\", \"JUMP\"]\nwalking");
});

test("signals", () => {
  const src = gd`
    signal health_changed(old, new)
    var hp = 10

    func _ready():
        health_changed.connect(_on_health_changed)
        health_changed.connect(func(o, n): print("lambda saw ", n))
        take(3)
        emit_signal("health_changed", 1, 2)

    func take(d):
        var old = hp
        hp -= d
        health_changed.emit(old, hp)

    func _on_health_changed(o, n):
        print("hp ", o, " -> ", n)
  `;
  assert.equal(out(src), "hp 10 -> 7\nlambda saw 7\nhp 1 -> 2\nlambda saw 2");
});

test("lambdas capture by value and Callable methods", () => {
  const src = ready(gd`
    var x = 1
    var f = func(): return x
    x = 2
    print(f.call())
    var add = func(a, b): return a + b
    print(add.call(2, 3), add.bind(10).call(5), add.callv([1, 1]))
    var g = func(n):
        if n > 0:
            return "pos"
        return "neg"
    print(g.call(1), g.call(-1))
  `);
  assert.equal(out(src), "1\n5152\nposneg");
  assert.match(err(ready("var f = func(): return 1\nf()")), /\.call/);
});

test("Vector2, Color, Rect2", () => {
  const src = ready(gd`
    var v = Vector2(3, 4)
    print(v, v.length(), v.normalized(), v * 2, v + Vector2.ONE, v.x)
    v.x = 10
    print(v)
    var p = Vector2i(2, 3)
    print(p, p + Vector2i(1, 1), p * 2)
    var r = Rect2(0, 0, 10, 10)
    print(r.has_point(Vector2(5, 5)), r.has_point(Vector2(11, 5)))
    print(Color.RED, Color(0.5, 0.5, 0.5).lightened(0.5))
    print(Vector2.UP, Vector2(1, 0).distance_to(Vector2(4, 4)))
  `);
  assert.equal(out(src), "(3.0, 4.0)5.0(0.6, 0.8)(6.0, 8.0)(4.0, 5.0)3.0\n(10.0, 4.0)\n(2, 3)(3, 4)(4, 6)\ntruefalse\n(1.0, 0.0, 0.0, 1.0)(0.75, 0.75, 0.75, 1.0)\n(0.0, -1.0)5.0");
});

test("global math helpers", () => {
  assert.equal(out(ready("print(abs(-3), abs(-2.5), max(1, 7, 3), min(2.0, 5), clamp(15, 0, 10), floor(2.7), round(2.5), sqrt(16))")), "32.572.0102.03.04.0");
  assert.equal(out(ready("print(len([1,2]), len(\"abc\"), int(\"42\"), float(\"1.5\"), str(1, 2), typeof(1) == TYPE_INT)")), "23421.512true");
  assert.equal(out(ready("seed(1)\nvar a = randi_range(1, 6)\nseed(1)\nprint(a == randi_range(1, 6))")), "true");
});

test("scene tree: nodes and _ready order", () => {
  const src = gd`
    extends Node

    class Child extends Node:
        func _ready():
            print("child ready: ", name)

    func _ready():
        var c = Child.new()
        c.name = "Kid"
        add_child(c)
        print(get_child_count(), " ", get_child(0).name)
        c.queue_free()
        print(get_child_count())
  `;
  assert.equal(out(src), "child ready: Kid\n1 Kid\n0");
});

test("_draw records commands and _process runs", async () => {
  const { runScript } = await import("../src/gd/index.js");
  const r = runScript(gd`
    extends Node2D
    var t = 0.0
    func _ready():
        position = Vector2(10, 20)
    func _process(delta):
        t += delta
        queue_redraw()
    func _draw():
        draw_rect(Rect2(0, 0, 5, 5), Color.RED)
        draw_circle(Vector2(1, 1), 3, Color.BLUE)
  `, { seed: 1 });
  assert.equal(r.error, null);
  const list = r.rt.collectDrawList(r.main);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].m.map((x) => x + 0), [1, 0, 0, 1, 10, 20]);
  assert.equal(list[0].cmds.length, 2);
  r.rt.processFrame(r.main, 0.5);
  assert.equal(r.rt.str(r.main.fields.get("t")), "0.5");
});

test("parse errors are friendly", () => {
  assert.match(err('print("x")'), /must go inside a function/);
  assert.match(err("func _ready():\nprint(1)"), /indented block/);
  assert.match(err("func _ready():\n    if true\n        pass"), /Expected ":"/);
  assert.match(err("func _ready():\n    print((1)"), /closing/);
  assert.match(err("func _ready():\n  print(1)\n    print(2)"), /indent/i);
});

test("infinite loops are stopped", () => {
  assert.match(err(ready("while true:\n    pass")), /infinite loop/);
});

test("visualizer records frames", async () => {
  const r = runScript(ready(gd`
    var a = [3, 1, 2]
    viz_watch(a)
    var t = a[0]
    a[0] = a[1]
    a[1] = t
  `), { seed: 1, viz: true });
  assert.equal(r.error, null);
  const f = r.rt.viz.frames;
  assert.equal(f.length, 3);
  assert.deepEqual(f[2].data[0], [1, 3, 2]);
  assert.deepEqual(f[1].reads, [[0, 0], [0, 1]]);
});

test("multi-line lambda as variable", () => {
  const src = ready(gd`
    var f = func(x):
        var y = x * 2
        return y + 1
    print(f.call(4))
  `);
  assert.equal(out(src), "9");
});

test("await on signal warns but continues", () => {
  const r = runScript(gd`
    signal done
    func _ready():
        await done
        print("after")
  `, { seed: 1 });
  assert.equal(r.error, null);
  assert.equal(outputText(r.output), "after");
});
