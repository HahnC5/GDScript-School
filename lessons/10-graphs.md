# Graphs and game algorithms
@id u10
@blurb Grids, flood fill, BFS, DFS, Dijkstra, A* and a playable capstone.

Maps, dungeons, road networks and friend lists are all **graphs**: things (nodes) connected by links (edges). This unit covers the algorithms behind pathfinding and procedural generation, and ends with a small playable game.

=== u10-grids | 2D grids | 2 | viz
--- body
### Arrays of arrays

Tile maps are naturally **2D grids**: an array of rows, each row an array of cells. We index them as `grid[y][x]`, row first:

```gdscript
var grid = [
    [0, 0, 1],
    [0, 1, 0],
]
print(grid[1][2])   # row 1, column 2 -> 0
print(grid.size(), "x", grid[0].size())   # 2x3 (rows x columns)
```

Building one takes a loop per dimension. Each row must be a **new** array:

```gdscript
var g = []
for y in h:
    var row = []
    for x in w:
        row.append(0)
    g.append(row)
```

> **Trap:** making one `row` and appending the same row `h` times gives you `h` references to the **same** array. Change one cell and the whole column changes!

### Neighbors

The 8 neighbors of `(x, y)` are every `(x + dx, y + dy)` with `dx` and `dy` in `-1..1`, except `(0, 0)`. Always **check bounds** before reading.

### Your task: Conway's Game of Life

- `make_grid(w, h, value)` returns an `h`-row by `w`-column grid filled with `value`.
- `count_neighbors(grid, x, y)` counts the live (`1`) cells among the up to 8 neighbors.
- `life_step(grid)` returns a **new** grid for the next generation:
  - a live cell with 2 or 3 live neighbors stays alive
  - a dead cell with exactly 3 live neighbors comes alive
  - everything else is dead

Run it and watch the "blinker" oscillate in the Visualizer.
--- starter
extends Node

func _ready():
    var g = make_grid(5, 5, 0)
    g[2][1] = 1
    g[2][2] = 1
    g[2][3] = 1
    viz_watch(g)
    for gen in 4:
        var next = life_step(g)
        for y in g.size():
            g[y] = next[y]
        viz_frame()

func make_grid(w, h, value):
    return []

func count_neighbors(grid, x, y):
    return 0

func life_step(grid):
    return grid
--- solution
extends Node

func _ready():
    var g = make_grid(5, 5, 0)
    g[2][1] = 1
    g[2][2] = 1
    g[2][3] = 1
    viz_watch(g)
    for gen in 4:
        var next = life_step(g)
        for y in g.size():
            g[y] = next[y]
        viz_frame()

func make_grid(w, h, value):
    var g = []
    for y in h:
        var row = []
        for x in w:
            row.append(value)
        g.append(row)
    return g

func count_neighbors(grid, x, y):
    var count := 0
    for dy in range(-1, 2):
        for dx in range(-1, 2):
            if dx == 0 and dy == 0:
                continue
            var nx = x + dx
            var ny = y + dy
            if ny >= 0 and ny < grid.size() and nx >= 0 and nx < grid[ny].size():
                count += grid[ny][nx]
    return count

func life_step(grid):
    var next = make_grid(grid[0].size(), grid.size(), 0)
    for y in grid.size():
        for x in grid[y].size():
            var n = count_neighbors(grid, x, y)
            if grid[y][x] == 1 and (n == 2 or n == 3):
                next[y][x] = 1
            elif grid[y][x] == 0 and n == 3:
                next[y][x] = 1
    return next
--- checks
expect: make_grid(3, 2, 7) => [[7, 7, 7], [7, 7, 7]]
run: var g = make_grid(2, 2, 0); g[0][0] = 5; return g[1][0] => 0
expect: count_neighbors([[1, 1, 1], [1, 0, 1], [1, 1, 1]], 1, 1) => 8
expect: count_neighbors([[1, 1], [0, 0]], 0, 0) => 1
expect: count_neighbors([[0, 1, 0], [0, 1, 0], [0, 1, 0]], 2, 1) => 3
expect: life_step([[0, 0, 0], [1, 1, 1], [0, 0, 0]]) => [[0, 1, 0], [0, 1, 0], [0, 1, 0]]
expect: life_step([[1, 1], [1, 1]]) => [[1, 1], [1, 1]]
run: var g = [[1, 0], [0, 0]]; life_step(g); return g => [[1, 0], [0, 0]]
--- hints
- In `make_grid`, create a fresh `row` inside the outer loop.
- In `count_neighbors`, loop `dy` and `dx` over `range(-1, 2)`, skip `(0, 0)`, and bounds-check before reading.
- `life_step` builds `next` with `make_grid` and fills it from the rules. Never modify `grid` itself.

=== u10-flood-fill | Flood fill (BFS) | 3 | viz
--- body
### The paint bucket

**Flood fill** changes a connected region of same-colored cells, just like a paint program's bucket tool. In games it's used for "which tiles can I reach?", territory, and finding rooms in generated maps.

It's a **breadth-first search** (BFS): start at one cell, then repeatedly take the next cell from a **queue**, and add its unvisited, same-colored neighbors (up, down, left and right) to the back of the queue. BFS spreads out in rings, like a ripple.

```gdscript
var queue = [start]
var head := 0
while head < queue.size():
    var cell = queue[head]
    head += 1
    for dir in [Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT]:
        var n = cell + dir
        ...
```

> `Vector2i` is a Vector2 with **integer** components, ideal for tile coordinates. `n.x` and `n.y` are ints.

To avoid processing a cell twice, change its color **when you add it** to the queue. Then it no longer matches the target color.

### Your task

Write `flood_fill(grid, start: Vector2i, new_value) -> int`. It replaces the connected region containing `start` (4-directional) with `new_value`, in place, and returns how many cells changed. If the start cell already has `new_value`, change nothing and return `0`.
--- starter
extends Node

func _ready():
    var g = [
        [1, 1, 0, 0, 2],
        [1, 0, 0, 2, 2],
        [1, 0, 1, 0, 0],
        [0, 0, 1, 1, 0],
    ]
    viz_watch(g)
    print(flood_fill(g, Vector2i(1, 1), 5))

func flood_fill(grid, start: Vector2i, new_value) -> int:
    return 0
--- solution
extends Node

func _ready():
    var g = [
        [1, 1, 0, 0, 2],
        [1, 0, 0, 2, 2],
        [1, 0, 1, 0, 0],
        [0, 0, 1, 1, 0],
    ]
    viz_watch(g)
    print(flood_fill(g, Vector2i(1, 1), 5))

func flood_fill(grid, start: Vector2i, new_value) -> int:
    var target = grid[start.y][start.x]
    if target == new_value:
        return 0
    var queue = [start]
    var head := 0
    grid[start.y][start.x] = new_value
    var changed := 1
    while head < queue.size():
        var cell = queue[head]
        head += 1
        for dir in [Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT]:
            var n = cell + dir
            if n.y < 0 or n.y >= grid.size() or n.x < 0 or n.x >= grid[n.y].size():
                continue
            if grid[n.y][n.x] == target:
                grid[n.y][n.x] = new_value
                changed += 1
                queue.append(n)
    return changed
--- checks
run: var g = [[1, 1, 0, 0, 2], [1, 0, 0, 2, 2], [1, 0, 1, 0, 0], [0, 0, 1, 1, 0]]; var n = flood_fill(g, Vector2i(1, 1), 5); return [n, g] => [7, [[1, 1, 5, 5, 2], [1, 5, 5, 2, 2], [1, 5, 1, 0, 0], [5, 5, 1, 1, 0]]]
run: var g = [[0, 0], [0, 0]]; return flood_fill(g, Vector2i(0, 0), 3) => 4
run: var g = [[3]]; return [flood_fill(g, Vector2i(0, 0), 3), g] => [0, [[3]]]
run: var g = [[1, 0, 1], [0, 1, 0], [1, 0, 1]]; return flood_fill(g, Vector2i(1, 1), 9) => 1
--- hints
- Remember the original `target` value first. If it equals `new_value`, return 0.
- Paint each cell as you enqueue it, and count it at the same time.
- Bounds-check `n` before reading `grid[n.y][n.x]`.

=== u10-bfs-path | Shortest paths with BFS | 3 | viz
--- body
### Distance rings

BFS visits cells in order of **distance** from the start: first everything 1 step away, then 2, then 3. So the first time BFS reaches the goal, it has found a **shortest path**, as long as every step costs the same.

Track distances in a separate grid. `-1` means "not reached yet":

```gdscript
dist[start.y][start.x] = 0
# when expanding `cell` to neighbor `n`:
dist[n.y][n.x] = dist[cell.y][cell.x] + 1
```

Watching `dist` in the Visualizer shows the BFS "wavefront" spreading out from the start.

### Your task

The map uses `0` for floor and `1` for wall. Write `shortest_path_length(grid, start: Vector2i, goal: Vector2i) -> int` that returns the minimum number of 4-directional steps from start to goal, or `-1` if the goal can't be reached.

Optionally `viz_watch(dist)` inside your function to watch it work.
--- starter
extends Node

func _ready():
    var level = [
        [0, 0, 0, 0, 1, 0],
        [1, 1, 0, 1, 1, 0],
        [0, 0, 0, 0, 0, 0],
        [0, 1, 1, 1, 1, 0],
        [0, 0, 0, 1, 0, 0],
    ]
    print(shortest_path_length(level, Vector2i(0, 0), Vector2i(4, 4)))

func shortest_path_length(grid, start: Vector2i, goal: Vector2i) -> int:
    return -1
--- solution
extends Node

func _ready():
    var level = [
        [0, 0, 0, 0, 1, 0],
        [1, 1, 0, 1, 1, 0],
        [0, 0, 0, 0, 0, 0],
        [0, 1, 1, 1, 1, 0],
        [0, 0, 0, 1, 0, 0],
    ]
    print(shortest_path_length(level, Vector2i(0, 0), Vector2i(4, 4)))

func shortest_path_length(grid, start: Vector2i, goal: Vector2i) -> int:
    var dist = []
    for y in grid.size():
        var row = []
        row.resize(grid[y].size())
        row.fill(-1)
        dist.append(row)
    viz_watch(dist)
    dist[start.y][start.x] = 0
    var queue = [start]
    var head := 0
    while head < queue.size():
        var cell = queue[head]
        head += 1
        if cell == goal:
            return dist[cell.y][cell.x]
        for dir in [Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT]:
            var n = cell + dir
            if n.y < 0 or n.y >= grid.size() or n.x < 0 or n.x >= grid[n.y].size():
                continue
            if grid[n.y][n.x] == 1 or dist[n.y][n.x] != -1:
                continue
            dist[n.y][n.x] = dist[cell.y][cell.x] + 1
            queue.append(n)
    return -1
--- checks
expect: shortest_path_length([[0, 0, 0, 0, 1, 0], [1, 1, 0, 1, 1, 0], [0, 0, 0, 0, 0, 0], [0, 1, 1, 1, 1, 0], [0, 0, 0, 1, 0, 0]], Vector2i(0, 0), Vector2i(4, 4)) => 10
expect: shortest_path_length([[0, 0], [0, 0]], Vector2i(0, 0), Vector2i(0, 0)) => 0
expect: shortest_path_length([[0, 1, 0]], Vector2i(0, 0), Vector2i(2, 0)) => -1
expect: shortest_path_length([[0, 0, 0], [0, 1, 0], [0, 0, 0]], Vector2i(0, 0), Vector2i(2, 2)) => 4
--- hints
- Build `dist` with the same shape as `grid`, filled with `-1`, and set the start to 0.
- Skip neighbors that are out of bounds, walls, or already have a distance.
- Return the distance as soon as you dequeue the goal. If the queue runs out first, return -1.

=== u10-graph-dfs | Graphs and DFS | 3
--- body
### Beyond grids

A general graph is often stored as an **adjacency list**: a dictionary from each node to an array of its neighbors.

```gdscript
var dungeon = {
    "entrance": ["hall"],
    "hall": ["entrance", "armory", "crypt"],
    "armory": ["hall"],
    "crypt": ["hall"],
    "vault": [],          # unreachable!
}
```

### Depth-first search

**DFS** goes as deep as possible down one path before backtracking. The recursive version is short:

```gdscript
func dfs(graph, node, visited):
    visited[node] = true
    for n in graph[node]:
        if not visited.has(n):
            dfs(graph, n, visited)
```

Using a dictionary as a **visited set** prevents infinite loops in graphs with cycles.

### Your task

- `reachable(graph, start) -> Array` returns every node reachable from `start` (including `start`), **sorted** alphabetically.
- `count_regions(graph) -> int` returns the number of **connected components**: separate groups of nodes with no links between them. (Assume links go both ways.)
--- starter
extends Node

func _ready():
    var dungeon = {
        "entrance": ["hall"],
        "hall": ["entrance", "armory", "crypt"],
        "armory": ["hall"],
        "crypt": ["hall"],
        "vault": [],
    }
    print(reachable(dungeon, "entrance"))
    print(count_regions(dungeon))

func reachable(graph, start) -> Array:
    return []

func count_regions(graph) -> int:
    return 0
--- solution
extends Node

func _ready():
    var dungeon = {
        "entrance": ["hall"],
        "hall": ["entrance", "armory", "crypt"],
        "armory": ["hall"],
        "crypt": ["hall"],
        "vault": [],
    }
    print(reachable(dungeon, "entrance"))
    print(count_regions(dungeon))

func dfs(graph, node, visited) -> void:
    visited[node] = true
    for n in graph[node]:
        if not visited.has(n):
            dfs(graph, n, visited)

func reachable(graph, start) -> Array:
    var visited = {}
    dfs(graph, start, visited)
    var out = visited.keys()
    out.sort()
    return out

func count_regions(graph) -> int:
    var visited = {}
    var regions := 0
    for node in graph:
        if not visited.has(node):
            regions += 1
            dfs(graph, node, visited)
    return regions
--- checks
expect: reachable({"entrance": ["hall"], "hall": ["entrance", "armory", "crypt"], "armory": ["hall"], "crypt": ["hall"], "vault": []}, "entrance") => ["armory", "crypt", "entrance", "hall"]
expect: reachable({"a": []}, "a") => ["a"]
expect: reachable({"a": ["b"], "b": ["c"], "c": ["a"]}, "b") => ["a", "b", "c"]
expect: count_regions({"entrance": ["hall"], "hall": ["entrance", "armory", "crypt"], "armory": ["hall"], "crypt": ["hall"], "vault": []}) => 2
expect: count_regions({"a": ["b"], "b": ["a"], "c": ["d"], "d": ["c"], "e": []}) => 3
expect: count_regions({}) => 0
--- hints
- Write a helper `dfs(graph, node, visited)` and reuse it in both functions.
- `reachable`: run DFS from `start`, then sort `visited.keys()`.
- `count_regions`: loop over all nodes. Each time you find an unvisited one, that's a new region, so DFS from it.

=== u10-dijkstra | Dijkstra's algorithm | 4
--- body
### When steps have different costs

BFS finds shortest paths when every step costs the same. But walking through a swamp costs more than walking on a road. With **weighted** edges you need **Dijkstra's algorithm**:

1. Set every distance to infinity, except the start, which is 0.
2. Repeatedly pick the **unvisited node with the smallest distance**.
3. Mark it visited, and for each neighbor, check whether going through this node is cheaper. If so, update the neighbor's distance (this is called **relaxing** an edge).
4. Stop when there are no reachable unvisited nodes left.

The graph is a dictionary of dictionaries, `node -> {neighbor: cost}`:

```gdscript
var roads = {
    "camp": {"forest": 4, "river": 1},
    "river": {"forest": 2, "town": 7},
    "forest": {"town": 3},
    "town": {},
}
```

From `camp`, going straight to the forest costs 4, but camp → river → forest costs only 3.

Picking the minimum by scanning every node is O(V²), which is fine for small maps. With a heap (last unit!) it becomes O(E log V).

### Your task

Write `dijkstra(graph, start) -> Dictionary` returning the shortest distance to every **reachable** node (including `start` at 0). Leave unreachable nodes out.

`INF` is a built-in constant for infinity.
--- starter
extends Node

func _ready():
    var roads = {
        "camp": {"forest": 4, "river": 1},
        "river": {"forest": 2, "town": 7},
        "forest": {"town": 3},
        "town": {},
    }
    print(dijkstra(roads, "camp"))

func dijkstra(graph, start) -> Dictionary:
    return {}
--- solution
extends Node

func _ready():
    var roads = {
        "camp": {"forest": 4, "river": 1},
        "river": {"forest": 2, "town": 7},
        "forest": {"town": 3},
        "town": {},
    }
    print(dijkstra(roads, "camp"))

func dijkstra(graph, start) -> Dictionary:
    var dist = {start: 0}
    var visited = {}
    while true:
        var current = null
        for node in dist:
            if not visited.has(node) and (current == null or dist[node] < dist[current]):
                current = node
        if current == null:
            break
        visited[current] = true
        for n in graph.get(current, {}):
            var cost = dist[current] + graph[current][n]
            if not dist.has(n) or cost < dist[n]:
                dist[n] = cost
    return dist
--- checks
expect: dijkstra({"camp": {"forest": 4, "river": 1}, "river": {"forest": 2, "town": 7}, "forest": {"town": 3}, "town": {}}, "camp") => {"camp": 0, "forest": 3, "river": 1, "town": 6}
expect: dijkstra({"a": {}}, "a") => {"a": 0}
expect: dijkstra({"a": {"b": 5}, "b": {}, "c": {"a": 1}}, "a") => {"a": 0, "b": 5}
expect: dijkstra({"a": {"b": 1, "c": 10}, "b": {"c": 1}, "c": {"a": 1}}, "a") => {"a": 0, "b": 1, "c": 2}
--- hints
- Keep `dist` with only the nodes you've reached so far. Then "unreachable" takes care of itself.
- Each round, scan `dist` for the unvisited node with the smallest distance. If there isn't one, you're done.
- Relax: `cost = dist[current] + graph[current][n]`. Update when `n` is new or `cost` is smaller.

=== u10-astar | Challenge: A* pathfinding | 5 | challenge viz
--- body
### Search toward the goal

**A\*** is the go-to pathfinding algorithm in games. It's Dijkstra with a twist: instead of always expanding the node with the smallest cost **so far** (`g`), it expands the node with the smallest **estimated total** `f = g + h`, where `h` is a **heuristic**, a guess of the remaining distance. On a 4-directional grid, the **Manhattan distance** `abs(dx) + abs(dy)` never overestimates, so A* still finds a shortest path while exploring far fewer cells.

To return the actual **path**, remember where each cell was reached **from** (`came_from[n] = cell`). Then walk backwards from the goal to the start and reverse the result.

> Godot has a built-in `AStarGrid2D` class for this. Knowing how it works lets you customize and debug it.

### Your task

Write `astar(grid, start: Vector2i, goal: Vector2i) -> Array` for a grid of `0` (floor) and `1` (wall). Return the path as an array of `Vector2i` from `start` to `goal` **inclusive**, or `[]` if there's no path. Several shortest paths may exist, and any of them is accepted.

You may reuse a priority-queue idea, or simply scan the open set for the lowest `f`. The grids are small.
--- starter
extends Node

func _ready():
    var level = [
        [0, 0, 0, 0, 0, 0, 0],
        [0, 1, 1, 1, 1, 1, 0],
        [0, 0, 0, 0, 0, 1, 0],
        [1, 1, 1, 1, 0, 1, 0],
        [0, 0, 0, 0, 0, 0, 0],
    ]
    var path = astar(level, Vector2i(0, 4), Vector2i(6, 0))
    print(path.size() - 1, " steps: ", path)

func astar(grid, start: Vector2i, goal: Vector2i) -> Array:
    return []
--- solution
extends Node

func _ready():
    var level = [
        [0, 0, 0, 0, 0, 0, 0],
        [0, 1, 1, 1, 1, 1, 0],
        [0, 0, 0, 0, 0, 1, 0],
        [1, 1, 1, 1, 0, 1, 0],
        [0, 0, 0, 0, 0, 0, 0],
    ]
    var path = astar(level, Vector2i(0, 4), Vector2i(6, 0))
    print(path.size() - 1, " steps: ", path)

func heuristic(a: Vector2i, b: Vector2i) -> int:
    return abs(a.x - b.x) + abs(a.y - b.y)

func astar(grid, start: Vector2i, goal: Vector2i) -> Array:
    var open = [start]
    var g = {start: 0}
    var came_from = {}
    var closed = {}
    while not open.is_empty():
        var best_i := 0
        for i in range(1, open.size()):
            if g[open[i]] + heuristic(open[i], goal) < g[open[best_i]] + heuristic(open[best_i], goal):
                best_i = i
        var cell = open[best_i]
        open.remove_at(best_i)
        if cell == goal:
            var path = [cell]
            while came_from.has(cell):
                cell = came_from[cell]
                path.append(cell)
            path.reverse()
            return path
        closed[cell] = true
        for dir in [Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT]:
            var n = cell + dir
            if n.y < 0 or n.y >= grid.size() or n.x < 0 or n.x >= grid[n.y].size():
                continue
            if grid[n.y][n.x] == 1 or closed.has(n):
                continue
            var cost = g[cell] + 1
            if not g.has(n) or cost < g[n]:
                g[n] = cost
                came_from[n] = cell
                if not open.has(n):
                    open.append(n)
    return []
--- checks
run: var p = astar([[0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 1, 0], [1, 1, 1, 1, 0, 1, 0], [0, 0, 0, 0, 0, 0, 0]], Vector2i(0, 4), Vector2i(6, 0)); return p.size() - 1 => 10
run: var grid = [[0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 1, 0], [1, 1, 1, 1, 0, 1, 0], [0, 0, 0, 0, 0, 0, 0]]; var p = astar(grid, Vector2i(0, 4), Vector2i(6, 0)); var ok = p[0] == Vector2i(0, 4) and p[-1] == Vector2i(6, 0); for i in range(1, p.size()): ok = ok and abs(p[i].x - p[i - 1].x) + abs(p[i].y - p[i - 1].y) == 1 and grid[p[i].y][p[i].x] == 0; return ok => true
expect: astar([[0, 1, 0], [0, 1, 0], [0, 1, 0]], Vector2i(0, 0), Vector2i(2, 0)) => []
expect: astar([[0]], Vector2i(0, 0), Vector2i(0, 0)) => [Vector2i(0, 0)]
run: var p = astar([[0, 0, 0], [0, 0, 0], [0, 0, 0]], Vector2i(0, 0), Vector2i(2, 2)); return p.size() => 5
--- hints
- Keep `g` (cost so far) and `came_from` dictionaries keyed by `Vector2i`, plus an `open` array and a `closed` set.
- Each loop: pick the open cell with the smallest `g[c] + heuristic(c, goal)` and remove it from `open`.
- When you pick the goal, rebuild the path by following `came_from` back to the start, then `reverse()` it.

=== u10-capstone | Capstone: Coin Rush | 4 | canvas challenge
--- body
### Make a game

Time to put it together. **Coin Rush** is a tiny arcade game: move the player with the **arrow keys** (or WASD), collect coins before the timer runs out, and try to beat your best score.

The game loop, drawing and spawning are written for you. They use `_process`, `_draw`, `Input`, `Vector2`, `randf_range` and `draw_string`. Read them! Your job is the three pure functions the game depends on:

1. `move(pos, dir, speed, delta, bounds: Rect2) -> Vector2` moves `pos` by `dir * speed * delta`, then **clamps** it so it stays inside `bounds` (`bounds.position` is the top-left corner and `bounds.end` the bottom-right).
2. `touching(a: Vector2, b: Vector2, radius_a, radius_b) -> bool` is `true` when two circles overlap or touch: the distance is at most the sum of the radii.
3. `format_time(seconds: float) -> String` returns `"0:07"` style text: whole minutes, a colon, then whole seconds padded to two digits. Round **up**, so `6.2` shows as `0:07` (`ceil` is your friend).

Once the checks pass, press **Run**, click the canvas and play. Then make it your own: add enemies, a dash, or a combo multiplier.
--- starter
extends Node2D

const SIZE := Vector2(480, 320)
const PLAYER_R := 12.0
const COIN_R := 8.0

var player := Vector2(240, 160)
var coins := []
var score := 0
var time_left := 20.0
var playing := true

func _ready():
    for i in 5:
        coins.append(random_spot())

func random_spot() -> Vector2:
    return Vector2(randf_range(30, SIZE.x - 30), randf_range(50, SIZE.y - 30))

func _process(delta):
    if playing:
        var dir = Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
        player = move(player, dir, 220.0, delta, Rect2(Vector2(PLAYER_R, 40 + PLAYER_R), SIZE - Vector2(PLAYER_R * 2, 40 + PLAYER_R * 2)))
        for i in coins.size():
            if touching(player, coins[i], PLAYER_R, COIN_R):
                score += 1
                coins[i] = random_spot()
        time_left -= delta
        if time_left <= 0:
            time_left = 0
            playing = false
    elif Input.is_action_just_pressed("ui_accept"):
        score = 0
        time_left = 20.0
        playing = true
    queue_redraw()

func _draw():
    draw_rect(Rect2(Vector2.ZERO, SIZE), Color("#10222a"))
    draw_rect(Rect2(0, 0, SIZE.x, 36), Color("#0b171c"))
    for c in coins:
        draw_circle(c, COIN_R, Color.GOLD)
        draw_circle(c + Vector2(-2, -2), 3, Color("#fff3b0"))
    draw_circle(player, PLAYER_R, Color("#4fd1c5"))
    draw_string(ThemeDB.fallback_font, Vector2(12, 24), "Coins: %d" % score, 0, -1, 18, Color.WHITE)
    draw_string(ThemeDB.fallback_font, Vector2(390, 24), format_time(time_left), 0, -1, 18, Color.WHITE)
    if not playing:
        draw_string(ThemeDB.fallback_font, Vector2(130, 170), "Time! Press Enter to play again", 0, -1, 18, Color.GOLD)

func move(pos: Vector2, dir: Vector2, speed: float, delta: float, bounds: Rect2) -> Vector2:
    return pos

func touching(a: Vector2, b: Vector2, radius_a: float, radius_b: float) -> bool:
    return false

func format_time(seconds: float) -> String:
    return ""
--- solution
extends Node2D

const SIZE := Vector2(480, 320)
const PLAYER_R := 12.0
const COIN_R := 8.0

var player := Vector2(240, 160)
var coins := []
var score := 0
var time_left := 20.0
var playing := true

func _ready():
    for i in 5:
        coins.append(random_spot())

func random_spot() -> Vector2:
    return Vector2(randf_range(30, SIZE.x - 30), randf_range(50, SIZE.y - 30))

func _process(delta):
    if playing:
        var dir = Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
        player = move(player, dir, 220.0, delta, Rect2(Vector2(PLAYER_R, 40 + PLAYER_R), SIZE - Vector2(PLAYER_R * 2, 40 + PLAYER_R * 2)))
        for i in coins.size():
            if touching(player, coins[i], PLAYER_R, COIN_R):
                score += 1
                coins[i] = random_spot()
        time_left -= delta
        if time_left <= 0:
            time_left = 0
            playing = false
    elif Input.is_action_just_pressed("ui_accept"):
        score = 0
        time_left = 20.0
        playing = true
    queue_redraw()

func _draw():
    draw_rect(Rect2(Vector2.ZERO, SIZE), Color("#10222a"))
    draw_rect(Rect2(0, 0, SIZE.x, 36), Color("#0b171c"))
    for c in coins:
        draw_circle(c, COIN_R, Color.GOLD)
        draw_circle(c + Vector2(-2, -2), 3, Color("#fff3b0"))
    draw_circle(player, PLAYER_R, Color("#4fd1c5"))
    draw_string(ThemeDB.fallback_font, Vector2(12, 24), "Coins: %d" % score, 0, -1, 18, Color.WHITE)
    draw_string(ThemeDB.fallback_font, Vector2(390, 24), format_time(time_left), 0, -1, 18, Color.WHITE)
    if not playing:
        draw_string(ThemeDB.fallback_font, Vector2(130, 170), "Time! Press Enter to play again", 0, -1, 18, Color.GOLD)

func move(pos: Vector2, dir: Vector2, speed: float, delta: float, bounds: Rect2) -> Vector2:
    var p = pos + dir * speed * delta
    p.x = clamp(p.x, bounds.position.x, bounds.end.x)
    p.y = clamp(p.y, bounds.position.y, bounds.end.y)
    return p

func touching(a: Vector2, b: Vector2, radius_a: float, radius_b: float) -> bool:
    return a.distance_to(b) <= radius_a + radius_b

func format_time(seconds: float) -> String:
    var total := int(ceil(seconds))
    return "%d:%02d" % [total / 60, total % 60]
--- checks
expect: move(Vector2(100, 100), Vector2(1, 0), 200.0, 0.5, Rect2(0, 0, 480, 320)) => Vector2(200, 100)
expect: move(Vector2(470, 10), Vector2(1, -1), 100.0, 1.0, Rect2(0, 0, 480, 320)) => Vector2(480, 0)
expect: move(Vector2(50, 50), Vector2(-1, 0), 100.0, 1.0, Rect2(20, 20, 100, 100)) => Vector2(20, 50)
expect: touching(Vector2(0, 0), Vector2(20, 0), 12.0, 8.0) => true
expect: touching(Vector2(0, 0), Vector2(21, 0), 12.0, 8.0) => false
expect: format_time(6.2) => "0:07"
expect: format_time(75.0) => "1:15"
expect: format_time(0.0) => "0:00"
noerror
--- hints
- In `move`, compute the new position first, then `clamp` x between `bounds.position.x` and `bounds.end.x`, and likewise y.
- `touching` is one line using `distance_to`.
- `int(ceil(seconds))` gives whole seconds rounded up. `"%d:%02d" % [total / 60, total % 60]` formats them.
