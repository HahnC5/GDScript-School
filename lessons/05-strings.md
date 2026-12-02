# Strings and problem solving
@id u5
@blurb Slicing, searching and transforming text, and the habits of a problem solver.

Text is everywhere in games: dialogue, save files, chat, item names. This unit builds your String toolbox and practices breaking problems into steps.

=== u5-string-methods | String toolbox | 2
--- body
### Strings are like arrays of characters

```gdscript
var s = "Godot"
print(s[0], s[-1], s.length())   # Gt5
```

Strings are **immutable**: methods return a *new* string and leave the original alone.

| Method | Example | Result |
|---|---|---|
| `to_upper()` / `to_lower()` | `"Hi".to_upper()` | `"HI"` |
| `substr(from, len)` | `"Godot".substr(1, 3)` | `"odo"` |
| `left(n)` / `right(n)` | `"Godot".left(2)` | `"Go"` |
| `find(what)` | `"Godot".find("d")` | `2` (or `-1`) |
| `begins_with` / `ends_with` | `"x.gd".ends_with(".gd")` | `true` |
| `replace(a, b)` | `"a-b".replace("-", "+")` | `"a+b"` |
| `split(sep)` | `"a,b".split(",")` | `["a", "b"]` |
| `sep.join(arr)` | `"-".join(["a", "b"])` | `"a-b"` |
| `strip_edges()` | `"  hi ".strip_edges()` | `"hi"` |

### Your task

- `initials(full_name)` turns `"ada byron lovelace"` into `"A.B.L."`. Words are separated by single spaces.
- `file_stem(path)` returns the file name without folders or extension: `"res://enemies/slime.gd"` becomes `"slime"`. Use the **last** `/` and the **last** `.` (`rfind` searches from the right).
--- starter
extends Node

func _ready():
    print(initials("ada byron lovelace"))
    print(file_stem("res://enemies/slime.gd"))

func initials(full_name):
    return ""

func file_stem(path):
    return path
--- solution
extends Node

func _ready():
    print(initials("ada byron lovelace"))
    print(file_stem("res://enemies/slime.gd"))

func initials(full_name):
    var out = ""
    for word in full_name.split(" "):
        out += word[0].to_upper() + "."
    return out

func file_stem(path):
    var name = path.substr(path.rfind("/") + 1)
    var dot = name.rfind(".")
    if dot == -1:
        return name
    return name.left(dot)
--- checks
expect: initials("ada byron lovelace") => "A.B.L."
expect: initials("Grace Hopper") => "G.H."
expect: file_stem("res://enemies/slime.gd") => "slime"
expect: file_stem("icon.png") => "icon"
expect: file_stem("res://a/b/my.save.json") => "my.save"
hidden expect: file_stem("README") => "README"
--- hints
- `word[0]` is the first letter of each word.
- `path.rfind("/")` gives the index of the last slash, or `-1` if there isn't one. `substr(index + 1)` takes everything after it.
- If there's no `.`, return the name unchanged.

=== u5-palindrome | Two pointers: palindromes | 2
--- body
### Thinking with indexes

A **palindrome** reads the same forwards and backwards: `"level"`, `"racecar"`.

You could reverse the string and compare. A more general technique is **two pointers**: one starts at the left, one at the right, and they walk toward each other:

```gdscript
var left := 0
var right := s.length() - 1
while left < right:
    if s[left] != s[right]:
        return false
    left += 1
    right -= 1
return true
```

This idea shows up again and again in algorithms. Get comfortable with it.

### Your task

Write `is_palindrome(text)` that:

- **ignores case**: `"Level"` counts
- **ignores everything that isn't a letter**: `"A man, a plan, a canal: Panama"` counts

Clean the string first, then use two pointers. Don't use `.reverse()`.

> A simple test for "is a letter": `ch.to_lower() != ch.to_upper()` is true only for letters.
--- starter
extends Node

func _ready():
    print(is_palindrome("A man, a plan, a canal: Panama"))

func is_palindrome(text):
    return false
--- solution
extends Node

func _ready():
    print(is_palindrome("A man, a plan, a canal: Panama"))

func is_palindrome(text):
    var s = ""
    for ch in text.to_lower():
        if ch != ch.to_upper():
            s += ch
    var left := 0
    var right := s.length() - 1
    while left < right:
        if s[left] != s[right]:
            return false
        left += 1
        right -= 1
    return true
--- checks
expect: is_palindrome("level") => true
expect: is_palindrome("Level") => true
expect: is_palindrome("godot") => false
expect: is_palindrome("A man, a plan, a canal: Panama") => true
expect: is_palindrome("") => true
hidden expect: is_palindrome("ab") => false
nosource: \.reverse\( => Use two pointers instead of reverse().
--- hints
- Build a cleaned string: loop over `text.to_lower()` and keep only letters.
- Then run the two-pointer loop from the lesson on the cleaned string.

=== u5-caesar | Character codes: Caesar cipher | 3
--- body
### Letters are numbers

Every character has a numeric **code** (Unicode). In GDScript:

```gdscript
print("A".unicode_at(0))   # 65
print(String.chr(66))      # B
```

The lowercase alphabet runs from `97` (`a`) to `122` (`z`). Uppercase runs from `65` to `90`.

### Wrapping around

To shift a letter by `k` and wrap past `z` back to `a`, convert it to a position `0..25`, add, and use `%`:

```gdscript
var pos = code - 97              # 0..25
var shifted = (pos + k) % 26     # wraps around
var new_code = shifted + 97
```

### Your task

Write `caesar(text, shift)` that shifts every **lowercase** letter by `shift` places (wrapping around), and leaves everything else (spaces, punctuation, uppercase) unchanged.

`caesar("hello, world", 3)` returns `"khoor, zruog"`.

Bonus: what does `caesar(caesar(t, 3), 23)` give you?
--- starter
extends Node

func _ready():
    print(caesar("hello, world", 3))

func caesar(text, shift):
    return text
--- solution
extends Node

func _ready():
    print(caesar("hello, world", 3))

func caesar(text, shift):
    var out = ""
    for ch in text:
        var code = ch.unicode_at(0)
        if code >= 97 and code <= 122:
            out += String.chr((code - 97 + shift) % 26 + 97)
        else:
            out += ch
    return out
--- checks
expect: caesar("hello, world", 3) => "khoor, zruog"
expect: caesar("xyz", 3) => "abc"
expect: caesar("Abc!", 1) => "Acd!"
expect: caesar(caesar("secret plans", 7), 19) => "secret plans"
hidden expect: caesar("a", 52) => "a"
--- hints
- Inside the loop, `ch.unicode_at(0)` gives the code of the current character.
- Only shift when `code >= 97 and code <= 122`.
- Build the result with `out += String.chr(...)`.

=== u5-parsing | Parsing save data | 3
--- body
### From text to data

Save files and config are often plain text that you need to **parse** back into data:

```
name=Ada
level=7
gold=120
```

Useful tools:

```gdscript
"  level = 7 ".strip_edges()       # "level = 7"
"level=7".split("=")              # ["level", "7"]
"7".to_int()                      # 7
"3.5".to_float()                  # 3.5
"abc".is_valid_int()              # false
```

`split` has an optional `allow_empty` argument: `"a\n\nb".split("\n", false)` drops the empty lines.

### Your task

Write `parse_save(text)` that turns lines of `key=value` into a dictionary:

- Skip blank lines and lines starting with `#` (comments).
- Strip spaces around keys and values.
- If a value is a valid int, store it as an **int**; otherwise store it as a String.

```
# my save
name = Ada
level=7

gold= 120
```

becomes `{"name": "Ada", "level": 7, "gold": 120}`.
--- starter
extends Node

func _ready():
    var text = "# my save\nname = Ada\nlevel=7\n\ngold= 120"
    print(parse_save(text))

func parse_save(text):
    return {}
--- solution
extends Node

func _ready():
    var text = "# my save\nname = Ada\nlevel=7\n\ngold= 120"
    print(parse_save(text))

func parse_save(text):
    var data = {}
    for line in text.split("\n"):
        line = line.strip_edges()
        if line == "" or line.begins_with("#"):
            continue
        var parts = line.split("=")
        var key = parts[0].strip_edges()
        var value = parts[1].strip_edges()
        if value.is_valid_int():
            data[key] = value.to_int()
        else:
            data[key] = value
    return data
--- checks
expect: parse_save("name = Ada\nlevel=7") => {"name": "Ada", "level": 7}
expect: parse_save("# comment\n\ngold= 120") => {"gold": 120}
expect: parse_save("") => {}
expect: parse_save("title = The Cave") => {"title": "The Cave"}
hidden expect: parse_save("  hp=-5  ") => {"hp": -5}
--- hints
- Loop over `text.split("\n")`. Strip each line, and `continue` if it's empty or starts with `#`.
- `line.split("=")` gives `[key, value]`. Strip both parts.
- Use `value.is_valid_int()` to decide between `value.to_int()` and the string itself.

=== u5-anagrams | Frequency maps: anagrams | 3
--- body
### Counting characters

Two words are **anagrams** if they use exactly the same letters the same number of times: `"listen"` and `"silent"`.

One approach is to sort the letters of both words and compare. Another, often faster, is a **frequency map**: a dictionary from each character to how many times it appears. If both words produce equal maps, they're anagrams.

Dictionaries compare by content with `==`:

```gdscript
print({"a": 1, "b": 2} == {"b": 2, "a": 1})   # true
```

### Your task

- `char_counts(word)` returns a frequency dictionary of the word's characters, ignoring spaces and case.
- `are_anagrams(a, b)` uses `char_counts` and returns `true` or `false`.
- `group_anagrams(words)` returns an array of groups, each group an array of words that are anagrams of each other. Keep the words in their original order inside each group, and order the groups by the first appearance of their first word.

`group_anagrams(["tea", "eat", "tan", "ate", "nat", "bat"])` returns `[["tea", "eat", "ate"], ["tan", "nat"], ["bat"]]`.
--- starter
extends Node

func _ready():
    print(are_anagrams("Listen", "Silent"))
    print(group_anagrams(["tea", "eat", "tan", "ate", "nat", "bat"]))

func char_counts(word):
    return {}

func are_anagrams(a, b):
    return false

func group_anagrams(words):
    return []
--- solution
extends Node

func _ready():
    print(are_anagrams("Listen", "Silent"))
    print(group_anagrams(["tea", "eat", "tan", "ate", "nat", "bat"]))

func char_counts(word):
    var counts = {}
    for ch in word.to_lower():
        if ch == " ":
            continue
        counts[ch] = counts.get(ch, 0) + 1
    return counts

func are_anagrams(a, b):
    return char_counts(a) == char_counts(b)

func group_anagrams(words):
    var groups = []
    for w in words:
        var placed = false
        for g in groups:
            if are_anagrams(g[0], w):
                g.append(w)
                placed = true
                break
        if not placed:
            groups.append([w])
    return groups
--- checks
expect: char_counts("Aab") => {"a": 2, "b": 1}
expect: are_anagrams("Listen", "Silent") => true
expect: are_anagrams("dormitory", "dirty room") => true
expect: are_anagrams("abc", "abd") => false
expect: are_anagrams("aab", "abb") => false
expect: group_anagrams(["tea", "eat", "tan", "ate", "nat", "bat"]) => [["tea", "eat", "ate"], ["tan", "nat"], ["bat"]]
expect: group_anagrams([]) => []
--- hints
- `char_counts` is the counting pattern from the dictionaries lesson. Skip spaces with `continue`.
- `are_anagrams` can be one line: compare the two dictionaries with `==`.
- For grouping, check each new word against the first word of every existing group.

=== u5-rle | Challenge: Run-length encoding | 4 | challenge
--- body
### Compress it

**Run-length encoding** replaces runs of repeated characters with the character and a count. It's used in image formats and level data:

```
"aaabccdddd"  ->  "a3b1c2d4"
```

1. `encode(s)` produces the encoded string. Every character gets a count, even single ones.
2. `decode(s)` turns it back. Counts can have **more than one digit**: `"x12y1"` decodes to twelve `x` characters followed by `y`.

`decode(encode(s)) == s` must hold for any string of letters.

> `"ab".repeat(3)` gives `"ababab"`, and `ch.is_valid_int()` tells you if a character is a digit.
--- starter
extends Node

func _ready():
    print(encode("aaabccdddd"))
    print(decode("x12y1"))

func encode(s):
    return ""

func decode(s):
    return ""
--- solution
extends Node

func _ready():
    print(encode("aaabccdddd"))
    print(decode("x12y1"))

func encode(s):
    if s == "":
        return ""
    var out = ""
    var current = s[0]
    var count := 0
    for ch in s:
        if ch == current:
            count += 1
        else:
            out += current + str(count)
            current = ch
            count = 1
    out += current + str(count)
    return out

func decode(s):
    var out = ""
    var i := 0
    while i < s.length():
        var ch = s[i]
        i += 1
        var digits = ""
        while i < s.length() and s[i].is_valid_int():
            digits += s[i]
            i += 1
        out += ch.repeat(digits.to_int())
    return out
--- checks
expect: encode("aaabccdddd") => "a3b1c2d4"
expect: encode("z") => "z1"
expect: encode("") => ""
expect: decode("a3b1c2d4") => "aaabccdddd"
expect: decode("x12y1") => "xxxxxxxxxxxxy"
expect: decode(encode("mississippi")) => "mississippi"
hidden expect: encode("aaaaaaaaaaaa") => "a12"
--- hints
- In `encode`, keep the current character and its count. When the character changes, write out the previous run.
- Don't forget to write out the **last** run after the loop ends.
- In `decode`, read one letter, then keep reading digits while `s[i].is_valid_int()`.
