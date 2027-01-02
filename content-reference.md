# Content reference: The Wind of Wadi Abqar

Generated from the registered schemas by `npm run content:build`. Do not edit it by hand.
How nodes are read is in [the data contract](https://github.com/rstevenson1237/display_engine/blob/main/docs/design/E1-E2-data-contract.md) section 5.2: one value is a property,
more than one value is a child node, and fields listed as arguments may be written as arguments in order.
Files use metres, seconds and degrees.

## Kinds

### `prefab`

Written `prefab "<id>"`.

A body of component nodes, plus `use "a" "b"`, `without "<component>"` and `child "<name>" { … }` (data contract 5.3).

### `level`

Written `level "<id>"`.

A body of settings blocks, `generate`, `spawn` and `on` rules (data contract 5.4 and 5.5).

### `language`

Written `language "<id>"`.

A body of `text "<id>" "<text>"` nodes. `{name}` in a text is filled by the caller (data contract 5.9).

### `game`

`game` has no id, and there is one. Without a `game` record every field takes its default.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `title` | text | "Untitled" | config | property |
| `start-level` | the id of a level or #null | #null | config | property |
| `tick-rate` | a whole number | 60 | config | property |
| `language` | text | "en" | config | property |
| `kits` | a list of text | (empty) | config | child node |
| `profile` | one of "smooth", "pixel" | "smooth" | config | property |
| `theme` | the id of a theme | "" | config | property |

### `theme`

Written `theme "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `background` | a colour written "#rrggbb" | "#0b0d14" | config | property |
| `panel` | a colour written "#rrggbb" | "#161a26" | config | property |
| `text` | a colour written "#rrggbb" | "#e8ecf4" | config | property |
| `muted` | a colour written "#rrggbb" | "#aab3c5" | config | property |
| `accent` | a colour written "#rrggbb" | "#f0b84a" | config | property |
| `accent-text` | a colour written "#rrggbb" | "#14110a" | config | property |
| `focus` | a colour written "#rrggbb" | "#7fd1ff" | config | property |
| `font` | text | "system-ui, sans-serif" | config | property |
| `size` | a number | 16 | config | property |
| `radius` | a number | 6 | config | property |
| `line` | a colour written "#rrggbb" | "#1a1420" | config | property |
| `colors` | a list of a child node | (empty) | config | one `color` child node per item |
| `color › name` | text | "" | config | property, or argument 1 |
| `color › value` | a colour written "#rrggbb" | "#ffffff" | config | property, or argument 2 |
| `shade` | a child node | (see fields) | config | child node |
| `shade › shadow` | a colour written "#rrggbb" | "#1a1a40" | config | property |
| `shade › highlight` | a colour written "#rrggbb" | "#fff4d0" | config | property |
| `shade › shadow-pull` | a number | 0.35 | config | property |
| `shade › highlight-pull` | a number | 0.25 | config | property |
| `shade › contrast` | a number | 1 | config | property |
| `shade › saturation` | a number | 1 | config | property |
| `light` | a child node or #null | #null | config | child node |
| `sound` | a child node or #null | #null | config | child node |

### `model`

Written `model "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `file` | text | "" | config | property |
| `rigged` | #true or #false | #false | config | property |
| `height` | a number | 1 | config | property |
| `bounds` | a child node | (see fields) | config | child node |
| `bounds › min` | 3 numbers | -0.5 0 -0.5 | config | child node |
| `bounds › max` | 3 numbers | 0.5 1 0.5 | config | child node |
| `clips` | a list of a child node | (empty) | config | one `clip` child node per item |
| `clip › state` | text | "" | config | property, or argument 1 |
| `clip › duration` | a number | 1 | config | property |
| `clip › loop` | #true or #false | #true | config | property |
| `lods` | a list of a number | (empty) | config | child node |
| `variants` | a whole number | 0 | config | property |

### `sprite`

Written `sprite "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `pack` | the id of a pack | "" | config | property |
| `kind` | text | "" | config | property |
| `states` | a list of text | (empty) | config | child node |
| `facings` | a whole number | 1 | config | property |
| `size` | 2 numbers | 32 32 | config | child node |
| `anchor` | 2 numbers | 16 32 | config | child node |

### `pack`

Written `pack "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `pixels-per-metre` | a number | 32 | config | property |
| `normals` | #true or #false | #false | config | property |

### `display`

Written `display "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `internal-height` | a whole number | 0 | config | property |
| `max-pixel-ratio` | a number | 2 | config | property |
| `antialias` | #true or #false | #false | config | property |

### `quality`

Written `quality "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `resolution-scale` | a number | 1 | config | property |
| `shadow-map-size` | a whole number | 1024 | config | property |
| `draw-distance` | a number | 80 | config | property |
| `local-shadows` | a whole number | 2 | config | property |
| `local-shadow-size` | a whole number | 256 | config | property |
| `shadow-distance` | a number | 30 | config | property |
| `local-shadow-every` | a whole number | 1 | config | property |

### `render-settings`

Written `render-settings "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `quality` | the id of a quality | "medium" | config | property |
| `snap-distance` | a number | 2 | config | property |

### `palette`

Written `palette "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `keys` | a list of a colour written "#rrggbb" | (empty) | config | one `key` child node per item |
| `rows` | a list of a child node | (empty) | config | one `row` child node per item |
| `row › name` | text | "" | config | property, or argument 1 |
| `row › colors` | a list of a colour written "#rrggbb" | (empty) | config | child node, or argument 2 |

### `budget`

Written `budget "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `calls` | a whole number | 400 | config | property |
| `triangles` | a whole number | 500000 | config | property |
| `textures` | a whole number | 64 | config | property |
| `tick-ms` | a number | 8 | config | property |
| `frame-ms` | a number | 16.7 | config | property |

### `brief`

Written `brief "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `of` | one of "model", "sprite", "picture", "sound", "tune" | "model" | config | property |
| `asset` | text | "" | config | property |
| `reads` | text | "" | config | property |
| `height` | a number | 0 | config | property |
| `pixels` | a whole number | 0 | config | property |
| `states` | a list of text | (empty) | config | child node |
| `triangles` | a whole number | 0 | config | property |
| `sockets` | a list of text | (empty) | config | child node |
| `facings` | a whole number | 0 | config | property |
| `level` | the id of a level | "" | config | property |

### `shape-form`

Written `shape-form "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `size` | 3 numbers | 1 1 1 | config | child node |
| `parts` | a list of a child node | (empty) | config | one `part` child node per item |
| `part › kind` | one of "box", "sphere", "capsule", "cylinder", "cone", "plane", "icosahedron" | "box" | config | property, or argument 1 |
| `part › at` | 3 numbers | 0 0 0 | config | child node |
| `part › turn` | 3 angles in degrees | 0 0 0 | config | child node |
| `part › size` | 3 numbers | 1 1 1 | config | child node |
| `part › color` | a colour written "#rrggbb" or #null | #null | config | property |
| `part › detail` | a whole number | 0 | config | property |

### `first-person-camera`

Written `first-person-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `eye-height` | a number | 1.6 | config | property |
| `pitch-min` | an angle in degrees | -85 | config | property |
| `pitch-max` | an angle in degrees | 85 | config | property |

### `third-person-camera`

Written `third-person-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `height` | a number | 1.5 | config | property |
| `distance` | a number | 4 | config | property |
| `min-distance` | a number | 1.5 | config | property |
| `max-distance` | a number | 8 | config | property |
| `shoulder` | a number | 0 | config | property |
| `pitch` | an angle in degrees | 15 | config | property |
| `pitch-min` | an angle in degrees | -30 | config | property |
| `pitch-max` | an angle in degrees | 70 | config | property |
| `lag` | a number | 0 | config | property |
| `probe-radius` | a number | 0.2 | config | property |
| `probe-return` | a number | 0.3 | config | property |
| `lock-ease` | a number | 0.12 | config | property |

### `strategy-camera`

Written `strategy-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 50 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `distance` | a number | 20 | config | property |
| `min-distance` | a number | 8 | config | property |
| `max-distance` | a number | 50 | config | property |
| `pitch` | an angle in degrees | 55 | config | property |
| `pan-speed` | a number | 1 | config | property |
| `bounds-min` | 2 numbers | 0 0 | config | child node |
| `bounds-max` | 2 numbers | 0 0 | config | child node |

### `top-down-camera`

Written `top-down-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `height` | a number | 15 | config | property |
| `pan-speed` | a number | 1 | config | property |

### `isometric-camera`

Written `isometric-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 45 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `pitch` | an angle in degrees | 35.264 | config | property |
| `distance` | a number | 30 | config | property |
| `pan-speed` | a number | 1 | config | property |

### `free-camera`

Written `free-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `speed` | a number | 6 | config | property |
| `start` | 3 numbers | 0 2 5 | config | child node |
| `pitch` | an angle in degrees | 0 | config | property |
| `pitch-min` | an angle in degrees | -89 | config | property |
| `pitch-max` | an angle in degrees | 89 | config | property |

### `camera-settings`

Written `camera-settings "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `blend` | a number | 0.5 | config | property |
| `shake-angle` | an angle in degrees | 4 | config | property |
| `shake-offset` | a number | 0.08 | config | property |
| `shake-frequency` | a number | 12 | config | property |
| `shake-decay` | a number | 1.5 | config | property |

### `camera-shake`

Written `camera-shake "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `trauma` | a number | 0.4 | config | property |

### `kit`

Written `kit "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `cell` | a number | 2 | config | property |
| `height` | a number | 3 | config | property |
| `wall` | a number | 0.4 | config | property |
| `floor` | a number | 0.2 | config | property |
| `door-width` | a number | 1 | config | property |
| `door-height` | a number | 2.1 | config | property |
| `double-width` | a number | 0 | config | property |
| `door-hinge` | a number | 0 | config | property |
| `model` | the id of a model | "" | config | property |
| `pieces` | a list of text | ["floor","wall","post","doorway","door","arch","ceiling"] | config | child node |
| `colors` | a child node | (see fields) | config | child node |
| `colors › floor` | a colour written "#rrggbb" | "#6d6a64" | config | property |
| `colors › wall` | a colour written "#rrggbb" | "#4a4640" | config | property |
| `colors › door` | a colour written "#rrggbb" | "#5a3d24" | config | property |

### `particles`

Written `particles "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `count` | a whole number | 16 | config | property |
| `max` | a whole number | 1024 | config | property |
| `life` | a number | 0.6 | config | property |
| `life-spread` | a number | 0.25 | config | property |
| `speed` | a number | 3 | config | property |
| `speed-spread` | a number | 0.3 | config | property |
| `direction` | 3 numbers | 0 1 0 | config | child node |
| `spread` | an angle in degrees | 45 | config | property |
| `radius` | a number | 0 | config | property |
| `gravity` | a number | -9.8 | config | property |
| `size` | a number | 0.1 | config | property |
| `size-end` | a number | 0.02 | config | property |
| `color` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `color-end` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `opacity` | a number | 1 | config | property |
| `blend` | one of "add", "normal" | "add" | config | property |

### `effect`

Written `effect "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `particles` | the id of a particles | "" | config | property |
| `sprite` | the id of a sprite | "" | config | property |
| `anchor` | text | "" | config | property |
| `offset` | 3 numbers | 0 0 0 | config | child node |
| `loop` | #true or #false | #false | config | property |
| `every` | a number | 0 | config | property |
| `scale` | a number | 1 | config | property |

### `input-context`

Written `input-context "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `active` | #true or #false | #false | config | property |
| `blocks` | #true or #false | #false | config | property |
| `pointer-lock` | #true or #false | #false | config | property |

### `action`

Written `action "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `context` | the id of a input-context | "play" | config | property |
| `keys` | a list of one of "Space", "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ", "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT", "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ", "Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Enter", "Escape", "Tab", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "CapsLock", "Backquote", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal", "NumpadEnter", "Mouse0", "Mouse1", "Mouse2" | (empty) | config | child node |
| `pad` | a list of one of "A", "B", "X", "Y", "LeftBumper", "RightBumper", "LeftTrigger", "RightTrigger", "Select", "Start", "LeftStickPress", "RightStickPress", "DPadUp", "DPadDown", "DPadLeft", "DPadRight", "Home" | (empty) | config | child node |

### `axis`

Written `axis "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `context` | the id of a input-context | "play" | config | property |
| `keys` | a list of one of "Space", "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ", "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT", "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ", "Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Enter", "Escape", "Tab", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "CapsLock", "Backquote", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal", "NumpadEnter", "Mouse0", "Mouse1", "Mouse2" | (empty) | config | child node |
| `pad` | a list of one of "LeftStickX", "LeftStickY", "RightStickX", "RightStickY", "LeftTrigger", "RightTrigger" | (empty) | config | child node |
| `mouse` | one of "none", "wheel", "x", "y" | "none" | config | property |
| `scale` | a number | 1 | config | property |
| `deadzone` | a number | 0.15 | config | property |

### `axis2`

Written `axis2 "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `context` | the id of a input-context | "play" | config | property |
| `keys` | a list of one of "Space", "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ", "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT", "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ", "Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Enter", "Escape", "Tab", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "CapsLock", "Backquote", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal", "NumpadEnter", "Mouse0", "Mouse1", "Mouse2" | (empty) | config | child node |
| `pad` | a list of one of "LeftStick", "RightStick", "DPad" | (empty) | config | child node |
| `mouse` | one of "none", "move" | "none" | config | property |
| `scale` | a number | 1 | config | property |
| `deadzone` | a number | 0.15 | config | property |

### `setting`

Written `setting "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `type` | one of "toggle", "range", "choice" | "toggle" | config | property |
| `value` | a number | 0 | config | property |
| `min` | a number | 0 | config | property |
| `max` | a number | 1 | config | property |
| `step` | a number | 0.1 | config | property |
| `choice` | text | "" | config | property |
| `options` | a list of a child node | (empty) | config | one `option` child node per item |
| `option › id` | text | "" | config | property, or argument 1 |
| `option › text` | the id of a text | "" | config | property |
| `text` | the id of a text | "" | config | property |
| `effect` | one of "none", "quality", "language", "interface-scale", "reduced-motion", "hold-toggle", "volume", "captions" | "none" | config | property |
| `actions` | a list of the id of a action | (empty) | config | child node |
| `bus` | text | "" | config | property |

### `screen`

Written `screen "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `layer` | one of "menu", "dialog" | "menu" | config | property |
| `title` | the id of a text | "" | config | property |
| `items` | a list of a child node | (empty) | config | one `item` child node per item |
| `item › type` | one of "button", "setting", "binding", "heading", "label", "bar" | "button" | config | property, or argument 1 |
| `item › text` | the id of a text | "" | config | property |
| `item › target` | text | "" | config | property |
| `item › do` | one of "none", "open", "back", "resume", "play", "restart", "menu", "reset-bindings", "reset-settings", "event", "save", "load" | "none" | config | property |
| `item › value` | text | "" | config | property |
| `item › anchor` | one of "top-left", "top", "top-right", "bottom-left", "bottom", "bottom-right", "center" | "top-left" | config | property |

### `hud`

Written `hud "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `items` | a list of a child node | (empty) | config | one `item` child node per item |
| `item › type` | one of "button", "setting", "binding", "heading", "label", "bar" | "button" | config | property, or argument 1 |
| `item › text` | the id of a text | "" | config | property |
| `item › target` | text | "" | config | property |
| `item › do` | one of "none", "open", "back", "resume", "play", "restart", "menu", "reset-bindings", "reset-settings", "event", "save", "load" | "none" | config | property |
| `item › value` | text | "" | config | property |
| `item › anchor` | one of "top-left", "top", "top-right", "bottom-left", "bottom", "bottom-right", "center" | "top-left" | config | property |

### `flow`

Written `flow "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `menu` | the id of a screen | "" | config | property |
| `pause` | the id of a screen | "" | config | property |
| `loading` | the id of a screen | "" | config | property |
| `hud` | the id of a hud | "" | config | property |
| `context` | the id of a input-context | "" | config | property |
| `pause-action` | the id of a action | "" | config | property |
| `back` | the id of a action | "" | config | property |
| `up` | the id of a action | "" | config | property |
| `down` | the id of a action | "" | config | property |
| `left` | the id of a action | "" | config | property |
| `right` | the id of a action | "" | config | property |
| `accept` | the id of a action | "" | config | property |
| `waiting` | the id of a text | "" | config | property |
| `play` | the id of a level | "" | config | property |
| `sound-move` | text | "" | config | property |
| `sound-accept` | text | "" | config | property |
| `sound-back` | text | "" | config | property |

### `cue`

Written `cue "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `bus` | one of "effects", "music", "interface" | "effects" | config | property |
| `volume` | a number | 1 | config | property |
| `spatial` | #true or #false | #false | config | property |
| `near` | a number | 1 | config | property |
| `far` | a number | 30 | config | property |
| `voices` | a whole number | 4 | config | property |
| `caption` | the id of a text | "" | config | property |
| `synth` | a list of a child node | (empty) | config | one `synth` child node per item |
| `synth › wave` | one of "sine", "square", "triangle", "saw", "noise" | "sine" | config | property |
| `synth › pitch` | a number | 440 | config | property |
| `synth › slide` | a number | 0 | config | property |
| `synth › delay` | a number | 0 | config | property |
| `synth › attack` | a number | 0.01 | config | property |
| `synth › hold` | a number | 0 | config | property |
| `synth › decay` | a number | 0.2 | config | property |
| `synth › volume` | a number | 1 | config | property |
| `synth › cutoff` | a number | 0 | config | property |
| `synth › vibrato` | a number | 0 | config | property |
| `synth › vibrato-rate` | a number | 6 | config | property |
| `synth › repeat` | a whole number | 1 | config | property |
| `synth › gap` | a number | 0 | config | property |
| `sound` | the id of a sound | "" | config | property |
| `vary` | a child node | (see fields) | config | child node |
| `vary › pitch` | a number | 0 | config | property |
| `vary › volume` | a number | 0 | config | property |

### `music`

Written `music "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `cue` | the id of a cue | "" | config | property |
| `tune` | the id of a tune | "" | config | property |
| `file` | text | "" | config | property |
| `volume` | a number | 1 | config | property |
| `loop` | #true or #false | #true | config | property |
| `fade` | a number | 1.5 | config | property |

### `echo`

Written `echo "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seconds` | a number | 1.5 | config | property |
| `delay` | a number | 0.02 | config | property |
| `level` | a number | 0.35 | config | property |
| `cutoff` | a number | 4000 | config | property |
| `fade` | a number | 0.5 | config | property |

### `audio-settings`

Written `audio-settings "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `voices` | a whole number | 24 | config | property |
| `loops` | a whole number | 8 | config | property |
| `sample-rate` | a whole number | 44100 | config | property |
| `caption-time` | a number | 2.5 | config | property |

### `sound`

Written `sound "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `style` | the id of a sound-style | "" | config | property |
| `variants` | a whole number | 1 | config | property |
| `loop` | a number | 0 | config | property |
| `level` | a number | -14 | config | property |
| `strike` | a list of a child node | (empty) | config | one `strike` child node per item |
| `strike › delay` | a number | 0 | config | property |
| `strike › gain` | a number | 1 | config | property |
| `strike › vary` | a number | 0.3 | config | property |
| `strike › material` | one of "metal", "wood", "stone", "glass", "bone", "ice", "cloth", "flesh", "dirt" or #null | #null | config | property, or argument 1 |
| `strike › size` | a number | 1 | config | property |
| `strike › pitch` | a number | 0 | config | property |
| `strike › force` | a number | 1 | config | property |
| `strike › damp` | a number | 1 | config | property |
| `scatter` | a list of a child node | (empty) | config | one `scatter` child node per item |
| `scatter › delay` | a number | 0 | config | property |
| `scatter › gain` | a number | 1 | config | property |
| `scatter › vary` | a number | 0.3 | config | property |
| `scatter › material` | one of "metal", "wood", "stone", "glass", "bone", "ice", "cloth", "flesh", "dirt" or #null | #null | config | property, or argument 1 |
| `scatter › count` | a whole number | 30 | config | property |
| `scatter › over` | a number | 0.3 | config | property |
| `scatter › size` | a number | 0.1 | config | property |
| `scatter › spread` | a number | 0.5 | config | property |
| `scatter › force` | a number | 0.5 | config | property |
| `scatter › fall` | a number | 0.5 | config | property |
| `scrape` | a list of a child node | (empty) | config | one `scrape` child node per item |
| `scrape › delay` | a number | 0 | config | property |
| `scrape › gain` | a number | 1 | config | property |
| `scrape › vary` | a number | 0.3 | config | property |
| `scrape › material` | one of "metal", "wood", "stone", "glass", "bone", "ice", "cloth", "flesh", "dirt" or #null | #null | config | property, or argument 1 |
| `scrape › length` | a number | 1 | config | property |
| `scrape › size` | a number | 0.4 | config | property |
| `scrape › rate` | a number | 40 | config | property |
| `scrape › peak` | a number | 110 | config | property |
| `scrape › force` | a number | 0.5 | config | property |
| `flow` | a list of a child node | (empty) | config | one `flow` child node per item |
| `flow › delay` | a number | 0 | config | property |
| `flow › gain` | a number | 1 | config | property |
| `flow › vary` | a number | 0.3 | config | property |
| `flow › length` | a number | 1 | config | property |
| `flow › low` | a number | 200 | config | property |
| `flow › high` | a number | 800 | config | property |
| `flow › sway` | a number | 0.5 | config | property |
| `flow › sway-rate` | a number | 0.3 | config | property |
| `flow › attack` | a number | 0.05 | config | property |
| `flow › decay` | a number | 0.3 | config | property |
| `tone` | a list of a child node | (empty) | config | one `tone` child node per item |
| `tone › delay` | a number | 0 | config | property |
| `tone › gain` | a number | 1 | config | property |
| `tone › vary` | a number | 0.3 | config | property |
| `tone › wave` | one of "sine", "square", "triangle", "saw", "noise" | "sine" | config | property |
| `tone › pitch` | a number | 440 | config | property |
| `tone › slide` | a number | 0 | config | property |
| `tone › attack` | a number | 0.01 | config | property |
| `tone › hold` | a number | 0 | config | property |
| `tone › decay` | a number | 0.2 | config | property |
| `tone › cutoff` | a number | 0 | config | property |
| `tone › vibrato` | a number | 0 | config | property |
| `tone › vibrato-rate` | a number | 6 | config | property |
| `tone › repeat` | a whole number | 1 | config | property |
| `tone › gap` | a number | 0 | config | property |

### `sound-style`

Written `sound-style "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `brightness` | a number | 0.5 | config | property |
| `roughness` | a number | 0.3 | config | property |
| `ring` | a number | 1 | config | property |
| `key` | text | "C" | config | property |
| `scale` | one of "major", "minor", "dorian", "phrygian", "lydian", "mixolydian", "harmonic-minor", "minor-pentatonic", "major-pentatonic" | "major" | config | property |
| `echo` | a number | 0.3 | config | property |

### `tune`

Written `tune "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `style` | the id of a sound-style | "" | config | property |
| `tempo` | a number | 90 | config | property |
| `beats` | a whole number | 4 | config | property |
| `bars` | a whole number | 8 | config | property |
| `chords` | text | "I" | config | property |
| `level` | a number | -18 | config | property |
| `layers` | a list of a child node | (empty) | config | one `layer` child node per item |
| `layer › id` | text | "" | config | property, or argument 1 |
| `layer › from` | the id of a intensity | "" | config | property |
| `layer › instrument` | one of "pad", "pluck", "bass", "bell", "lead", "drone", "drum", "shaker" or #null | #null | config | property |
| `layer › pattern` | text | "x" | config | property |
| `layer › notes` | text | "chord" | config | property |
| `layer › octave` | a whole number | 4 | config | property |
| `layer › gain` | a number | 1 | config | property |
| `layer › pan` | a number | 0 | config | property |

### `intensity`

Written `intensity "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `level` | a number | 0 | config | property |
| `fade` | a number | 1 | config | property |

### `land-rules`

Written `land-rules "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `lowest` | a number | -12 | config | property |
| `highest` | a number | 120 | config | property |
| `flood-every` | a whole number | 2 | config | property |
| `flood-cells` | a whole number | 512 | config | property |

### `land-tool`

Written `land-tool "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `change` | a number | -4 | config | property |
| `radius` | a number | 10 | config | property |
| `flat` | a number | 0.5 | config | property |
| `length` | a number | 28 | config | property |
| `across` | #true or #false | #false | config | property |
| `floor` | a number | -1000 | config | property |

### `spell`

Written `spell "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | the id of a text | "" | config | property |
| `does` | one of "bolt", "keepstone", "shape", "rock", "storm", "eruption", "dead", "arc", "grapple", "siphon", "wind", "mend", "ward", "mirror", "cloak", "lookout", "home", "gather" | "bolt" | config | property |
| `level` | a whole number | 0 | config | property |
| `group` | text | "" | config | property |
| `group-wait` | a number | 0 | config | property |
| `cost` | a number | 0 | config | property |
| `wait` | a number | 0.5 | config | property |
| `rapid-level` | a whole number | 0 | config | property |
| `rapid-wait` | a number | 0 | config | property |
| `cheap-level` | a whole number | 0 | config | property |
| `cheaper` | a number | 0 | config | property |
| `range` | a number | 90 | config | property |
| `color` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `bolt` | the id of a prefab | "" | config | property |
| `speed` | a number | 90 | config | property |
| `radius` | a number | 1 | config | property |
| `assist` | an angle in degrees | 0 | config | property |
| `assist-near` | an angle in degrees | 0 | config | property |
| `harm` | a number | 0 | config | property |
| `castle-harm` | a number | 0 | config | property |
| `claims` | #true or #false | #false | config | property |
| `lasts` | a number | 0 | config | property |
| `amount` | a number | 0 | config | property |
| `delay` | a number | 1.5 | config | property |
| `drop` | a number | 60 | config | property |
| `tool` | the id of a land-tool | "" | config | property |
| `undead` | the id of a undead | "" | config | property |
| `effect` | the id of a effect | "" | config | property |

### `castle-rules`

Written `castle-rules "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `above-sea` | a number | 2 | config | property |
| `bank` | a number | 0.8 | config | property |
| `height` | a number | 14 | config | property |
| `height-per-level` | a number | 3 | config | property |
| `keep` | a number | 6 | config | property |
| `rise` | a number | 1.5 | config | property |
| `room` | a number | 50 | config | property |
| `apart` | a number | 120 | config | property |
| `repair-after` | a number | 10 | config | property |
| `repair` | a number | 5 | config | property |
| `spill-globe` | a whole number | 20 | config | property |
| `guard` | a number | 30 | config | property |
| `keep-spells` | a number | 60 | config | property |
| `new-balloon` | a number | 30 | config | property |
| `archer-every` | a number | 2 | config | property |
| `archer-reach` | a number | 80 | config | property |
| `archer-shot` | the id of a shot | "" | config | property |
| `intake` | a number | 20 | config | property |
| `intake-speed` | a number | 8 | config | property |
| `grace` | a number | 0.25 | config | property |
| `crush` | a number | 9 | config | property |

### `castle-level`

Written `castle-level "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `balloons` | a whole number | 1 | config | property |
| `reach` | a number | 30 | config | property |
| `health` | a number | 200 | config | property |
| `side` | a number | 40 | config | property |
| `rings` | a whole number | 0 | config | property |
| `walls` | a whole number | 0 | config | property |

### `castle-ring`

Written `castle-ring "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `at` | a number | 16 | config | property |
| `tower-height` | a number | 9 | config | property |
| `wall-height` | a number | 5 | config | property |
| `tower-archers` | a whole number | 0 | config | property |
| `wall-archers` | a whole number | 0 | config | property |

### `shot`

Written `shot "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `prefab` | the id of a prefab | "" | config | property |
| `speed` | a number | 40 | config | property |
| `range` | a number | 100 | config | property |
| `radius` | a number | 0.8 | config | property |
| `harm` | a number | 2 | config | property |
| `castle-harm` | a number or #null | #null | config | property |
| `house-harm` | a number | 0 | config | property |
| `raises` | the id of a undead | "" | config | property |
| `spread` | a number | 0 | config | property |
| `gravity` | a number | 0 | config | property |
| `burst` | a number | 0 | config | property |
| `effect` | the id of a effect | "" | config | property |

### `water-rules`

Written `water-rules "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 4 | config | property |
| `ashore` | a number | 60 | config | property |

### `mind`

Written `mind "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `every` | a number | 0.1 | config | property |
| `wobble` | an angle in degrees | 0 | config | property |
| `eager` | a number | 1 | config | property |
| `busy` | a number | 1 | config | property |
| `speed` | a number | 1 | config | property |
| `lift` | a number | 12 | config | property |
| `careful` | a number | 40 | config | property |
| `raid-level` | a whole number | 99 | config | property |
| `raid-after` | a number | 0 | config | property |
| `raid-every` | a number | 240 | config | property |
| `raid-for` | a number | 120 | config | property |
| `raids` | one of "near", "rich" | "near" | config | property |
| `alarm` | a number | 2 | config | property |
| `hurries` | a number | 1500 | config | property |
| `defends` | a number | 0 | config | property |
| `steals` | a number | 0 | config | property |
| `hunts` | a number | -40 | config | property |
| `fights` | a number | 0 | config | property |
| `balloons` | a number | 0 | config | property |
| `villages` | a number | 0 | config | property |
| `even` | a number | 4 | config | property |
| `plot` | a number | 40 | config | property |

### `undead`

Written `undead "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `prefab` | the id of a prefab | "" | config | property |
| `most` | a whole number | 12 | config | property |
| `mana` | a whole number | 0 | config | property |
| `per-house` | a whole number | 2 | config | property |

### `difficulty`

Written `difficulty "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `busy` | a number | 1 | config | property |
| `eager` | a number | 1 | config | property |
| `later` | a number | 0 | config | property |
| `harm` | a number | 1 | config | property |

### `surface`

Written `surface "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `pattern` | one of "courses", "plaster", "stars", "screen", "planks", "weave", "ripples", "beds", "scrub" | "courses" | config | property |
| `size` | a number | 4 | config | property |
| `depth` | a number | 0.05 | config | property |
| `across` | a whole number | 4 | config | property |
| `rows` | a whole number | 4 | config | property |
| `seed` | a whole number | 1 | config | property |
| `main` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `second` | a colour written "#rrggbb" | "#d8d0c4" | config | property |
| `line` | a colour written "#rrggbb" | "#8a8076" | config | property |

### `cloth`

Written `cloth "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `stiffness` | a number | 0.2 | config | property |
| `drag` | a number | 6 | config | property |
| `damping` | a number | 1.5 | config | property |
| `weight` | a number | 1 | config | property |
| `hold` | a number | 400 | config | property |
| `loose-hold` | a number | 8 | config | property |
| `gusts` | a number | 0.2 | config | property |
| `still-air` | a number | 5 | config | property |
| `gust-length` | a number | 1 | config | property |
| `gust-speed` | a number | 2 | config | property |
| `gust-share` | a number | 0.2 | config | property |
| `rounds` | a whole number | 4 | config | property |

### `signs`

Written `signs "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `slow-spell` | a number | 1 | config | property |
| `cast-star` | a number | 8 | config | property |
| `claim-star` | a number | 5 | config | property |
| `house-star` | a number | 15 | config | property |
| `castle-star` | a number | 70 | config | property |
| `star-lasts` | a number | 0.9 | config | property |
| `hit-lasts` | a number | 0.25 | config | property |
| `arc-lasts` | a number | 1.1 | config | property |
| `faint` | a number | 30 | config | property |
| `smokes` | a number | 0.67 | config | property |
| `burns` | a number | 0.34 | config | property |
| `castle-shakes` | a number | 120 | config | property |
| `rock-shakes` | a number | 35 | config | property |

### `hears`

Written `hears "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `event` | text | "" | config | property |
| `field` | text | "" | config | property |
| `is` | text | "" | config | property |
| `not` | text | "" | config | property |
| `by` | text | "player" | config | property |
| `whose` | one of "any", "mine", "others" | "any" | config | property |
| `at` | text | "at" | config | property |
| `gap` | a number | 0 | config | property |
| `cue` | the id of a cue | "" | config | property |

### `score`

Written `score "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `menu` | the id of a music | "" | config | property |
| `level` | the id of a music | "" | config | property |
| `rivals` | the id of a music | "" | config | property |
| `raid` | the id of a cue | "" | config | property |
| `again` | a number | 30 | config | property |
| `uneasy` | a number | 200 | config | property |
| `near` | a number | 80 | config | property |
| `holds` | a number | 8 | config | property |

### `friend`

Written `friend "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `rooms` | text | "" | config | property |
| `site` | text | "" | config | property |
| `stun` | text | "" | config | property |
| `delay` | a whole number | 3 | config | property |
| `delay-least` | a whole number | 2 | config | property |
| `delay-most` | a whole number | 6 | config | property |
| `waits` | a number | 1 | config | property |
| `lost` | a number | 3 | config | property |
| `takeover` | a number | 60 | config | property |
| `count` | a number | 3 | config | property |
| `stand-in` | the id of a mind | "" | config | property |
| `stand-in-name` | the id of a text | "" | config | property |

### `worm`

Written `worm "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `hide` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `belly` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `gullet` | a colour of the theme by name, or "#rrggbb" | "background" | config | property |
| `tooth` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `height` | a number | 10 | config | property |
| `girth` | a number | 1.7 | config | property |
| `rings` | a whole number | 13 | config | property |

### `crab`

Written `crab "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `shell` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `limb` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `claw` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `eye` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `gold` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `glass` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `lumps` | a whole number | 16 | config | property |

### `egg`

Written `egg "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `shell` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `spots` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |

### `jinn`

Written `jinn "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `skin` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `smoke` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `cloth` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `sash` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `gold` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `eye` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `broad` | a number | 1 | config | property |

### `griffin`

Written `griffin "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `coat` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `plume` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `wing` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `beak` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `collar` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `eye` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `span` | a number | 11 | config | property |

### `drake`

Written `drake "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `hide` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `belly` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `wing` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `horn` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `fire` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `span` | a number | 15 | config | property |
| `height` | a number | 4 | config | property |
| `stout` | a number | 1 | config | property |
| `legs` | a whole number | 2 | config | property |
| `plates` | a whole number | 9 | config | property |

### `kraken`

Written `kraken "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `skin` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `spots` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `under` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `mouth` | a colour of the theme by name, or "#rrggbb" | "background" | config | property |
| `eye` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `tooth` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `arms` | a whole number | 8 | config | property |
| `reach` | a number | 8.5 | config | property |

### `flying-fish`

Written `flying-fish "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `back` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `belly` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `fin` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `span` | a number | 2.6 | config | property |

### `wasp`

Written `wasp "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `band` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `dark` | a colour of the theme by name, or "#rrggbb" | "background" | config | property |
| `wing` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `eye` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |

### `gull-flock`

Written `gull-flock "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `body` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `wing` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `tip` | a colour of the theme by name, or "#rrggbb" | "background" | config | property |
| `beak` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `span` | a number | 3.6 | config | property |

### `skeleton`

Written `skeleton "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `bone` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `rags` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `mail` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `glow` | a colour of the theme by name, or "#rrggbb" | "focus" | config | property |
| `banner` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `weed` | a whole number | 0 | config | property |

### `arrow`

Written `arrow "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `shaft` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `head` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `fletch` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `long` | a number | 2 | config | property |

### `dart`

Written `dart "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `core` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `rays` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `size` | a number | 0.5 | config | property |

### `lump`

Written `lump "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `rock` | a colour of the theme by name, or "#rrggbb" | "background" | config | property |
| `fire` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `size` | a number | 2 | config | property |
| `rough` | a number | 0.25 | config | property |
| `burns` | a number | 0.5 | config | property |
| `cuts` | a whole number | 2 | config | property |
| `seed` | a whole number | 1 | config | property |

### `keystone`

Written `keystone "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `stone` | a colour of the theme by name, or "#rrggbb" | "text" | config | property |
| `band` | a colour of the theme by name, or "#rrggbb" | "accent" | config | property |
| `earth` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `size` | a number | 6 | config | property |

### `cloud`

Written `cloud "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `top` | a colour of the theme by name, or "#rrggbb" | "muted" | config | property |
| `base` | a colour of the theme by name, or "#rrggbb" | "background" | config | property |
| `size` | a number | 42 | config | property |
| `puffs` | a whole number | 22 | config | property |
| `seed` | a whole number | 5 | config | property |

## Components

### `transform` (Transform)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `position` | 3 numbers | 0 0 0 | state | child node |
| `rotation` | 3 angles in degrees | 0 0 0 | state | child node |
| `scale` | 3 numbers | 1 1 1 | state | child node |

### `parent` (Parent)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `name` (Name)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `value` | text | "" | config | property, or argument 1 |

### `origin` (Origin)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `prefab` | the id of a prefab | "" | config | property |
| `spawn` | a whole number | -1 | config | property |
| `seed` | a whole number | 0 | config | property |

### `persist` (Persist)

No fields.

### `shape` (Shape)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `kind` | one of "box", "sphere", "capsule", "cylinder", "cone", "plane", "icosahedron" | "box" | config | property, or argument 1 |
| `size` | 3 numbers | 1 1 1 | config | child node |
| `detail` | a whole number | 0 | config | property |
| `shading` | one of "auto", "flat", "smooth" | "auto" | config | property |
| `form` | the id of a shape-form | "" | config | property |
| `color` | a colour written "#rrggbb" | "#a0a0a0" | config | property |
| `cast-shadow` | #true or #false | #true | config | property |
| `receive-shadow` | #true or #false | #true | config | property |
| `batch` | #true or #false | #false | config | property |

### `art-model` (ArtModel)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `model` | the id of a model | "" | config | property, or argument 1 |
| `scale` | a number | 1 | config | property |
| `bake` | one of "build", "load" | "build" | config | property |
| `vary` | #true or #false | #false | config | property |
| `params` | a list of a child node | (empty) | config | one `param` child node per item |
| `param › name` | text | "" | config | property, or argument 1 |
| `param › value` | a number | 0 | config | property, or argument 2 |
| `batch` | #true or #false | #false | config | property |
| `stand-in` | a number | 0 | config | property |
| `stand-in-size` | a whole number | 64 | config | property |

### `art-sprite` (ArtSprite)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `sprite` | the id of a sprite | "" | config | property, or argument 1 |
| `lit` | #true or #false | #false | config | property |
| `variant` | a whole number | 0 | config | property |

### `art-surface` (ArtSurface)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `tile` | the id of a sprite | "" | config | property, or argument 1 |
| `tile-size` | a number | 1 | config | property |

### `animator` (Animator)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `state` | text | "idle" | state | property |
| `since` | a whole number | 0 | state | property |
| `rate` | a number | 1 | state | property |

### `light` (Light)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `kind` | one of "point", "spot", "directional" | "point" | config | property, or argument 1 |
| `color` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `intensity` | a number | 1 | config | property |
| `range` | a number | 0 | config | property |
| `decay` | a number | 2 | config | property |
| `angle` | an angle in degrees | 30 | config | property |
| `cast-shadow` | #true or #false | #false | config | property |

### `recolor` (Recolor)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `palette` | the id of a palette | "" | config | property, or argument 1 |
| `row` | text | "" | state | property |

### `hidden` (Hidden)

No fields.

### `terrain` (Terrain)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `key` | text | "" | config | property |
| `size` | a number | 64 | config | property |
| `cells` | a whole number | 64 | config | property |
| `low` | a colour written "#rrggbb" | "#4b6b3a" | config | property |
| `high` | a colour written "#rrggbb" | "#9a8f6a" | config | property |

### `dungeon-map` (DungeonMap)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `key` | text | "" | config | property |
| `cols` | a whole number | 40 | config | property |
| `rows` | a whole number | 30 | config | property |
| `cell` | a number | 2 | config | property |
| `wall-height` | a number | 3 | config | property |
| `floor` | a colour written "#rrggbb" | "#6d6a64" | config | property |
| `wall` | a colour written "#rrggbb" | "#3b3936" | config | property |
| `kit` | the id of a kit | "" | config | property |
| `seed` | a whole number | 0 | config | property |
| `ceiling` | #true or #false | #false | config | property |
| `nav-cell` | a number | 0.4 | config | property |

### `kit-piece` (KitPiece)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `kit` | the id of a kit | "" | config | property, or argument 1 |
| `piece` | text | "door" | config | property, or argument 2 |

### `ground` (Ground)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `key` | text | "" | config | property |
| `tiles` | a list of a child node | (empty) | config | one `tile` child node per item |
| `tile › class` | text | "" | config | property, or argument 1 |
| `tile › sprite` | text | "" | config | property |
| `tile › color` | a colour written "#rrggbb" or #null | #null | config | property |
| `outside` | a colour written "#rrggbb" | "#3a5e7a" | config | property |

### `effects` (Effects)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `on` | a list of a child node | (empty) | config | one `on` child node per item |
| `on › event` | text | "" | config | property, or argument 1 |
| `on › effect` | the id of a effect | "" | config | property, or argument 2 |
| `on › field` | text | "" | config | property |
| `on › at` | text | "" | config | property |
| `always` | a list of the id of a effect | (empty) | config | one `always` child node per item |

### `sound-on` (SoundOn)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `event` | text | "" | config | property, or argument 1 |
| `cue` | the id of a cue | "" | config | property |

### `sounds` (Sounds)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `on` | a list of a child node | (empty) | config | one `on` child node per item |
| `on › event` | text | "" | config | property, or argument 1 |
| `on › cue` | the id of a cue | "" | config | property, or argument 2 |
| `on › field` | text | "" | config | property |
| `on › at` | text | "" | config | property |
| `loop` | a list of the id of a cue | (empty) | config | one `loop` child node per item |

### `echo-zone` (EchoZone)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `echo` | the id of a echo | "" | config | property, or argument 1 |
| `size` | 3 numbers | 0 0 0 | config | child node |

### `land` (Land)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `bands` | a list of a child node | (empty) | config | one `band` child node per item |
| `band › at` | a number | 0 | config | property, or argument 1 |
| `band › color` | a colour written "#rrggbb" | "#ffffff" | config | property, or argument 2 |
| `rock` | a colour written "#rrggbb" | "#c9764f" | config | property |
| `bed` | a colour written "#rrggbb" | "#e3ab7c" | config | property |
| `scrub` | a number | 1 | config | property |
| `settle` | a number | 0.35 | config | property |

### `wizard` (Wizard)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |

### `caster` (Caster)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `most` | a number | 100 | config | property |
| `most-per-level` | a number | 20 | config | property |
| `refill` | a number | 2 | config | property |
| `refill-per-level` | a number | 1 | config | property |
| `refill-at-home` | a number | 8 | config | property |
| `mana` | a number | 100 | state | property |
| `kept-level` | a whole number | 0 | state | property |
| `kept-until` | a whole number | 0 | state | property |

### `carpet` (Carpet)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 26 | config | property |
| `reverse` | a number | 12 | config | property |
| `slide` | a number | 16 | config | property |
| `grip` | a number | 2.2 | config | property |
| `turn-ease` | a number | 5 | config | property |
| `turn-rate` | an angle in degrees | 160 | config | property |
| `lowest` | a number | 3 | config | property |
| `highest` | a number | 70 | config | property |
| `climb-rate` | a number | 20 | config | property |
| `follow` | a number | 3 | config | property |
| `rise` | a number | 45 | config | property |
| `sink` | a number | 28 | config | property |
| `ahead` | a number | 1.2 | config | property |
| `lean` | an angle in degrees | 32 | config | property |
| `tip` | an angle in degrees | 22 | config | property |
| `margin` | a number | 24 | config | property |
| `eye` | a number | 2.4 | config | property |
| `velocity` | 3 numbers | 0 0 0 | state | child node |
| `yaw` | a number | 0 | state | property |
| `bank` | a number | 0 | state | property |
| `nose` | a number | 0 | state | property |
| `lift` | a number | 0 | state | property |
| `flying` | #true or #false | #false | state | property |
| `want` | a child node | (see fields) | state | child node |
| `want › yaw` | a number | 0 | config | property |
| `want › pitch` | a number | 0 | config | property |
| `want › climb` | a number | 0 | config | property |
| `want › forward` | a number | 0 | config | property |
| `want › right` | a number | 0 | config | property |
| `want › left-hand` | #true or #false | #false | config | property |
| `want › right-hand` | #true or #false | #false | config | property |

### `hands` (Hands)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `left` | the id of a spell | "" | state | property |
| `right` | the id of a spell | "" | state | property |
| `knows` | a list of the id of a spell | (empty) | state | child node |
| `aim-help` | a number | 1 | config | property |
| `ready` | a list of a child node | (empty) | state | child node |
| `ready › spell` | text | "" | config | property |
| `ready › tick` | a whole number | 0 | config | property |

### `purse` (Purse)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `mana` | a whole number | 0 | state | property, or argument 1 |

### `globe` (Globe)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `size` | a number | 0.25 | config | property |
| `gravity` | a number | 12 | config | property |
| `owner` | a whole number | -1 | state | property |
| `fall` | a number | 0 | state | property |
| `drawn` | #true or #false | #false | state | property |
| `adrift` | a whole number | 0 | state | property |
| `ashore` | #true or #false | #false | state | property |
| `shore` | 3 numbers | 0 0 0 | state | child node |
| `pulled-until` | a whole number | 0 | state | property |
| `pulled-by` | a whole number | -1 | state | property |
| `pull-to` | 3 numbers | 0 0 0 | state | child node |

### `life` (Life)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `points` | a number | 5 | state | property |
| `most` | a number | 5 | config | property |
| `size` | a number | 0.8 | config | property |

### `bolt` (Bolt)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `spell` | the id of a spell | "" | state | property |
| `owner` | a whole number | 0 | state | property |
| `target` | an entity's name | (none) | state | property |
| `velocity` | 3 numbers | 0 0 0 | state | child node |
| `left` | a number | 0 | state | property |

### `keepstone` (Keepstone)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | state | property |
| `cost` | a number | 0 | state | property |
| `speed` | a number | 40 | state | property |
| `crushes` | #true or #false | #false | state | property |

### `castle` (Castle)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | state | property |
| `level` | a whole number | 1 | state | property |
| `raised` | a whole number | 0 | state | property |
| `health` | a number | 200 | state | property |
| `hurt-at` | a whole number | -100000 | state | property |
| `guard-until` | a whole number | 0 | state | property |
| `waiting` | a list of a whole number | (empty) | state | child node |

### `balloon` (Balloon)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 8 | config | property |
| `climb` | a number | 6 | config | property |
| `carries` | a whole number | 40 | config | property |
| `cruise` | a number | 14 | config | property |
| `hang` | a number | 4 | config | property |
| `queue` | a number | 6 | config | property |
| `home` | an entity's name | (none) | state | property |
| `target` | an entity's name | (none) | state | property |
| `owner` | a whole number | 0 | state | property |

### `shoal` (Shoal)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fish` | a whole number | 8 | config | property |
| `roams` | a number | 60 | config | property |
| `speed` | a number | 5 | config | property |
| `flee` | a number | 11 | config | property |
| `wary` | a number | 32 | config | property |
| `height` | a number | 8 | config | property |
| `climb` | a number | 4 | config | property |
| `castle` | a whole number | 0 | config | property |
| `released` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `goal` | 3 numbers | 0 0 0 | state | child node |

### `fish` (Fish)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `circle` | a number | 7 | config | property |
| `turn` | a number | 0.7 | config | property |
| `speed` | a number | 9 | config | property |
| `dart` | a number | 17 | config | property |
| `grip` | a number | 3 | config | property |
| `climb` | a number | 4 | config | property |
| `startle` | a number | 22 | config | property |
| `scatter` | a number | 3 | config | property |
| `shoal` | an entity's name | (none) | state | property |
| `place` | a whole number | 0 | state | property |
| `velocity` | 3 numbers | 0 0 0 | state | child node |
| `scared-until` | a whole number | 0 | state | property |
| `scare` | 3 numbers | 0 0 0 | state | child node |

### `goal` (Goal)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `target` | a whole number | 100 | config | property, or argument 1 |
| `first` | a whole number | 4 | config | property |
| `winner` | a whole number | -1 | state | property |
| `won-at` | a whole number | -1 | state | property |
| `warn-at` | a number | 0.75 | config | property |
| `warned` | a list of a whole number | (empty) | state | child node |

### `body` (Body)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `heal-at-home` | a number | 10 | config | property |
| `back` | a number | 5 | config | property |
| `started` | #true or #false | #false | state | property |
| `start` | 3 numbers | 0 0 0 | state | child node |
| `fallen-until` | a whole number | 0 | state | property |
| `ward` | a number | 0 | state | property |
| `ward-until` | a whole number | 0 | state | property |
| `wind-until` | a whole number | 0 | state | property |
| `wind` | a number | 1 | state | property |
| `wind-way` | a whole number | 1 | state | property |
| `mend-until` | a whole number | 0 | state | property |
| `mend` | a number | 0 | state | property |
| `cloak-until` | a whole number | 0 | state | property |
| `look-until` | a whole number | 0 | state | property |
| `mirror-until` | a whole number | 0 | state | property |
| `home-at` | a whole number | 0 | state | property |
| `held-by` | an entity's name | (none) | state | property |
| `held-until` | a whole number | 0 | state | property |
| `held-pull` | a number | 0 | state | property |

### `creature` (Creature)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `hostile` | #true or #false | #false | state | property |
| `grounded` | #true or #false | #false | config | property |
| `stony` | #true or #false | #false | config | property |
| `crushable` | #true or #false | #false | config | property |
| `name` | the id of a text | "" | config | property |
| `hidden` | #true or #false | #false | state | property |
| `velocity` | 3 numbers | 0 0 0 | state | child node |

### `burrower` (Burrower)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 7 | config | property |
| `depth` | a number | 9 | config | property |
| `roams` | a number | 120 | config | property |
| `senses` | a number | 90 | config | property |
| `under-least` | a number | 4 | config | property |
| `under-most` | a number | 8 | config | property |
| `up` | a number | 4 | config | property |
| `first` | a number | 0 | config | property |
| `rise` | a number | 0.5 | config | property |
| `shot` | the id of a shot | "" | config | property |
| `every` | a number | 1 | config | property |
| `mouth` | a number | 4 | config | property |
| `tunnel` | the id of a land-tool | "" | config | property |
| `tunnel-every` | a number | 8 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `goal` | 3 numbers | 0 0 0 | state | child node |
| `next` | a whole number | 0 | state | property |
| `since` | a whole number | 0 | state | property |
| `is-up` | #true or #false | #false | state | property |
| `dug` | a number | 0 | state | property |

### `shot` (Shot)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `shot` | the id of a shot | "" | state | property |
| `owner` | a whole number | 0 | state | property |
| `velocity` | 3 numbers | 0 0 0 | state | child node |
| `left` | a number | 0 | state | property |
| `spares` | an entity's name | (none) | state | property |
| `until` | a whole number | 0 | state | property |

### `rock` (Rock)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `spell` | the id of a spell | "" | state | property |
| `owner` | a whole number | 0 | state | property |
| `speed` | a number | 30 | state | property |

### `storm` (Storm)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 3 | config | property |
| `every` | a number | 1 | config | property |
| `climbs` | a number | 6 | config | property |
| `height` | a number | 34 | config | property |
| `spell` | the id of a spell | "" | state | property |
| `owner` | a whole number | 0 | state | property |
| `yaw` | a number | 0 | state | property |
| `from` | a whole number | 0 | state | property |
| `until` | a whole number | 0 | state | property |

### `rival` (Rival)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `mind` | the id of a mind | "" | config | property, or argument 1 |
| `name` | the id of a text | "" | config | property |

### `eruption` (Eruption)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `throws` | the id of a shot | "" | config | property |
| `every` | a number | 0.5 | config | property |
| `flies` | a number | 2.4 | config | property |
| `near` | a number | 12 | config | property |
| `far` | a number | 42 | config | property |
| `pushes` | a whole number | 8 | config | property |
| `push-every` | a number | 0.2 | config | property |
| `spell` | the id of a spell | "" | state | property |
| `owner` | a whole number | 0 | state | property |
| `castle` | an entity's name | (none) | state | property |
| `level` | a whole number | 0 | state | property |
| `pushed` | a whole number | 0 | state | property |
| `from` | a whole number | 0 | state | property |
| `until` | a whole number | 0 | state | property |

### `stone` (Stone)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `gives` | one of "spell", "ambush", "meteors" | "spell" | config | property, or argument 1 |
| `reach` | a number | 30 | config | property |
| `spell` | the id of a spell | "" | config | property |
| `creature` | the id of a prefab | "" | config | property |
| `count` | a whole number | 2 | config | property |
| `ring` | a number | 20 | config | property |
| `meteor` | the id of a spell | "" | config | property |
| `warn` | a number | 2 | config | property |
| `lasts` | a number | 8 | config | property |
| `every` | a number | 0.4 | config | property |
| `spread` | a number | 30 | config | property |
| `set-off` | a whole number | -1 | state | property |

### `gulls` (Gulls)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 14 | config | property |
| `senses` | a number | 220 | config | property |
| `circle` | a number | 12 | config | property |
| `turn` | a number | 0.7 | config | property |
| `height` | a number | 20 | config | property |
| `climb` | a number | 6 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `over` | an entity's name | (none) | state | property |

### `swarm` (Swarm)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `creature` | the id of a prefab | "" | config | property |
| `count` | a whole number | 6 | config | property |
| `roams` | a number | 30 | config | property |
| `speed` | a number | 5 | config | property |
| `height` | a number | 7 | config | property |
| `senses` | a number | 75 | config | property |
| `chases` | a number | 260 | config | property |
| `released` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `goal` | 3 numbers | 0 0 0 | state | child node |
| `prey` | an entity's name | (none) | state | property |

### `stinger` (Stinger)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 46 | config | property |
| `lag` | a number | 2.5 | config | property |
| `grip` | a number | 5 | config | property |
| `circle` | a number | 4 | config | property |
| `harm` | a number | 3 | config | property |
| `every` | a number | 1.5 | config | property |
| `reach` | a number | 3 | config | property |
| `veers` | a number | 9 | config | property |
| `swarm` | an entity's name | (none) | state | property |
| `place` | a whole number | 0 | state | property |
| `velocity` | 3 numbers | 0 0 0 | state | child node |
| `ready` | a whole number | 0 | state | property |

### `hoarder` (Hoarder)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 5 | config | property |
| `roams` | a number | 70 | config | property |
| `smells` | a number | 130 | config | property |
| `wades` | a number | 1.5 | config | property |
| `sees` | a number | 60 | config | property |
| `fire` | the id of a shot | "" | config | property |
| `fire-every` | a number | 2 | config | property |
| `arc-at` | a whole number | 40 | config | property |
| `arc-every` | a number | 3 | config | property |
| `arc-harm` | a number | 10 | config | property |
| `arc-reach` | a number | 45 | config | property |
| `rock-at` | a whole number | 80 | config | property |
| `rock` | the id of a spell | "" | config | property |
| `rock-every` | a number | 6 | config | property |
| `eggs-at` | a whole number | 120 | config | property |
| `eggs` | a whole number | 2 | config | property |
| `egg` | the id of a prefab | "" | config | property |
| `egg-mana` | a whole number | 20 | config | property |
| `most` | a whole number | 12 | config | property |
| `health` | a number | 30 | config | property |
| `health-per-mana` | a number | 1 | config | property |
| `girth` | a number | 0.7 | config | property |
| `girth-per-mana` | a number | 0.01 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `goal` | 3 numbers | 0 0 0 | state | child node |
| `lost-until` | a whole number | 0 | state | property |

### `egg` (Egg)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `hatches` | a number | 60 | config | property |
| `creature` | the id of a prefab | "" | config | property |
| `at` | a whole number | 0 | state | property |

### `mirage` (Mirage)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `senses` | a number | 85 | config | property |
| `roams` | a number | 200 | config | property |
| `first` | a number | 1 | config | property |
| `every` | a number | 8 | config | property |
| `near` | a number | 22 | config | property |
| `drains` | a number | 4 | config | property |
| `takes` | a number | 5 | config | property |
| `reach` | a number | 45 | config | property |
| `fire` | the id of a shot | "" | config | property |
| `fire-every` | a number | 1.2 | config | property |
| `floats` | a number | 1.5 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `prey` | an entity's name | (none) | state | property |
| `came` | a whole number | -100000 | state | property |
| `next` | a whole number | 0 | state | property |

### `warden` (Warden)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `nests` | a number | 130 | config | property |
| `looks` | a number | 5 | config | property |
| `speed` | a number | 26 | config | property |
| `sits` | a number | 0.2 | config | property |
| `flies` | a number | 14 | config | property |
| `circle` | a number | 30 | config | property |
| `harm` | a number | 10 | config | property |
| `every` | a number | 1.6 | config | property |
| `reach` | a number | 55 | config | property |
| `rage` | a number | 20 | config | property |
| `chases` | a number | 260 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `nest` | 3 numbers | 0 0 0 | state | child node |
| `foe` | an entity's name | (none) | state | property |
| `until` | a whole number | 0 | state | property |

### `house` (House)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `size` | a number | 4.5 | config | property |
| `middle` | a number | 4.5 | config | property |
| `most` | a number | 60 | config | property |
| `mends` | a number | 2 | config | property |
| `gives` | a whole number | 2 | config | property |
| `every` | a number | 60 | config | property |
| `loyal` | a whole number | 3 | config | property |
| `forgets` | a number | 10 | config | property |
| `stands` | a number | 1.5 | config | property |
| `drowns` | a number | 20 | config | property |
| `spill-globe` | a whole number | 20 | config | property |
| `health` | a number | 60 | state | property |
| `owner` | a whole number | -1 | state | property |
| `claimant` | a whole number | -1 | state | property |
| `claims` | a whole number | 0 | state | property |
| `claimed-at` | a whole number | 0 | state | property |
| `hurt-at` | a whole number | -100000 | state | property |
| `next` | a whole number | 0 | state | property |
| `gift` | an entity's name | (none) | state | property |
| `raises` | the id of a undead | "" | state | property |
| `raises-for` | a whole number | -1 | state | property |
| `raises-until` | a whole number | 0 | state | property |

### `soldier` (Soldier)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `undead` | the id of a undead | "" | config | property |
| `speed` | a number | 3 | config | property |
| `reach` | a number | 35 | config | property |
| `shot` | the id of a shot | "" | config | property |
| `every` | a number | 2.5 | config | property |
| `wades` | a number | 1 | config | property |
| `climbs` | a number | 1 | config | property |
| `rises` | a number | 1.5 | config | property |
| `apart` | a number | 2.4 | config | property |
| `middle` | a number | 1.4 | config | property |
| `owner` | a whole number | -1 | state | property |
| `until` | a whole number | 0 | state | property |
| `since` | a whole number | 0 | state | property |
| `landed` | #true or #false | #false | state | property |
| `foe` | an entity's name | (none) | state | property |

### `grave` (Grave)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `undead` | the id of a undead | "" | state | property, or argument 1 |
| `after` | a number | 0 | config | property |
| `spread` | a number | 9 | config | property |
| `count` | a whole number | 0 | state | property |
| `owner` | a whole number | -1 | state | property |
| `until` | a whole number | 0 | state | property |

### `maw` (Maw)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 7 | config | property |
| `crawls` | a number | 0.8 | config | property |
| `needs` | a number | 2.5 | config | property |
| `roams` | a number | 90 | config | property |
| `senses` | a number | 95 | config | property |
| `near` | a number | 20 | config | property |
| `grip` | a number | 38 | config | property |
| `holds` | a number | 3 | config | property |
| `pull` | a number | 14 | config | property |
| `grip-every` | a number | 10 | config | property |
| `every` | a number | 2 | config | property |
| `gathers` | a number | 0.8 | config | property |
| `wide` | a number | 6 | config | property |
| `harm` | a number | 14 | config | property |
| `rides` | a number | 1.5 | config | property |
| `eyes` | a number | 6 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `goal` | 3 numbers | 0 0 0 | state | child node |
| `prey` | an entity's name | (none) | state | property |
| `grip-at` | a whole number | 0 | state | property |
| `gather-at` | a whole number | 0 | state | property |
| `strike-at` | a whole number | 0 | state | property |
| `aim` | 3 numbers | 0 0 0 | state | child node |

### `cinderwing` (Cinderwing)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `speed` | a number | 30 | config | property |
| `flies` | a number | 14 | config | property |
| `circle` | a number | 32 | config | property |
| `swoops` | a number | 13 | config | property |
| `roams` | a number | 300 | config | property |
| `hunts` | a number | 240 | config | property |
| `sees` | a number | 60 | config | property |
| `rests` | a number | 25 | config | property |
| `first` | a number | 0 | config | property |
| `fire` | the id of a shot | "" | config | property |
| `breath` | a whole number | 3 | config | property |
| `gap` | a number | 0.25 | config | property |
| `every` | a number | 2.4 | config | property |
| `reach` | a number | 55 | config | property |
| `loses` | a number | 0.8 | config | property |
| `searches` | a number | 6 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `prey` | an entity's name | (none) | state | property |
| `seen` | a whole number | 0 | state | property |
| `search-until` | a whole number | 0 | state | property |
| `rest-until` | a whole number | 0 | state | property |

### `sleeper` (Sleeper)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `dens` | a number | 100 | config | property |
| `depth` | a number | 14 | config | property |
| `hears` | a number | 90 | config | property |
| `rises` | a number | 4 | config | property |
| `speed` | a number | 24 | config | property |
| `flies` | a number | 20 | config | property |
| `circle` | a number | 38 | config | property |
| `sees` | a number | 140 | config | property |
| `roams` | a number | 240 | config | property |
| `anger` | a number | 8 | config | property |
| `calms` | a number | 12 | config | property |
| `fire` | the id of a shot | "" | config | property |
| `breath` | a whole number | 5 | config | property |
| `gap` | a number | 0.15 | config | property |
| `every` | a number | 3 | config | property |
| `reach` | a number | 75 | config | property |
| `started` | #true or #false | #false | state | property |
| `home` | 3 numbers | 0 0 0 | state | child node |
| `does` | one of "sleeps", "rises", "hunts", "returns" | "sleeps" | state | property |
| `since` | a whole number | 0 | state | property |
| `busy-at` | a whole number | 0 | state | property |
| `prey` | an entity's name | (none) | state | property |
| `foe` | an entity's name | (none) | state | property |
| `foe-until` | a whole number | 0 | state | property |

### `tide` (Tide)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `rises` | a list of a child node | (empty) | config | one `rise` child node per item |
| `rise › at` | a number | 0 | config | property |
| `rise › to` | a number | 0 | config | property |
| `rise › over` | a number | 40 | config | property |
| `step` | a number | 0.2 | config | property |
| `harm` | a number | 10 | config | property |

### `sea` (Sea)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `size` | a number | 2400 | config | property |
| `deep` | a colour written "#rrggbb" | "#1f6a70" | config | property |
| `shallow` | a colour written "#rrggbb" | "#4fa39a" | config | property |
| `foam` | a colour written "#rrggbb" | "#e6f2ec" | config | property |
| `sky` | a colour written "#rrggbb" | "#cfe3e6" | config | property |
| `clear` | a number | 6 | config | property |

### `carpet-look` (CarpetLook)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `width` | a number | 2.6 | config | property |
| `length` | a number | 4 | config | property |
| `cloth` | a colour written "#rrggbb" | "#a8324a" | config | property |
| `trim` | a colour written "#rrggbb" | "#e8c169" | config | property |
| `robe` | a colour written "#rrggbb" | "#2f4a8a" | config | property |
| `skin` | a colour written "#rrggbb" | "#a8754e" | config | property |
| `beard` | a colour written "#rrggbb" | "#3a2a22" | config | property |
| `turban` | a colour written "#rrggbb" | "#f6efe0" | config | property |
| `jewel` | a colour written "#rrggbb" | "#2fb0a0" | config | property |
| `ripple` | a number | 0.16 | config | property |

### `globe-look` (GlobeLook)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `free` | a colour written "#rrggbb" | "#ffc933" | config | property |
| `bands` | a colour written "#rrggbb" | "#fff6df" | config | property |

### `castle-look` (CastleLook)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `stone` | a colour written "#rrggbb" | "#dcb684" | config | property |
| `shade` | a colour written "#rrggbb" | "#e9d3a8" | config | property |
| `roof` | a colour written "#rrggbb" | "#2f9aa6" | config | property |
| `door` | a colour written "#rrggbb" | "#8a5a34" | config | property |
| `inside` | a colour written "#rrggbb" | "#2a1a14" | config | property |
| `gold` | a colour written "#rrggbb" | "#e8b64a" | config | property |

### `balloon-look` (BalloonLook)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `basket` | a colour written "#rrggbb" | "#a8743f" | config | property |
| `pale` | a colour written "#rrggbb" | "#fff1d6" | config | property |
| `gold` | a colour written "#rrggbb" | "#e8b64a" | config | property |
| `cargo` | a colour written "#rrggbb" | "#ffc933" | config | property |

### `stone-look` (StoneLook)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `stone` | a colour written "#rrggbb" | "#6d7480" | config | property |
| `marks` | a colour written "#rrggbb" | "#7fe3e0" | config | property |

### `house-look` (HouseLook)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `wall` | a colour written "#rrggbb" | "#f4ead8" | config | property |
| `foot` | a colour written "#rrggbb" | "#d0a878" | config | property |
| `roof` | a colour written "#rrggbb" | "#2f9aa6" | config | property |
| `door` | a colour written "#rrggbb" | "#7a5234" | config | property |
| `inside` | a colour written "#rrggbb" | "#2a1a14" | config | property |
| `awning` | a colour written "#rrggbb" | "#b5482f" | config | property |
| `gold` | a colour written "#rrggbb" | "#e8b64a" | config | property |
| `free` | a colour written "#rrggbb" | "#e9e4d6" | config | property |
| `height` | a number | 9.5 | config | property |

### `figure` (Figure)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `model` | the id of a model | "" | config | property, or argument 1 |
| `drop` | a number | 0 | config | property |
| `aims` | #true or #false | #false | config | property |
| `spins` | a number | 0 | config | property |
| `strike-at` | a number | 0 | config | property |
| `shadow` | #true or #false | #true | config | property |

### `groves` (Groves)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `most` | a whole number | 420 | config | property |
| `cover` | a number | 0.3 | config | property |
| `lowest` | a number | 1.6 | config | property |
| `highest` | a number | 13 | config | property |
| `steepest` | a number | 0.35 | config | property |
| `short` | a number | 5 | config | property |
| `tall` | a number | 9 | config | property |
| `trunk` | a colour written "#rrggbb" | "#8a6a48" | config | property |
| `leaf` | a colour written "#rrggbb" | "#5f7f3a" | config | property |
| `dates` | a colour written "#rrggbb" | "#b5622a" | config | property |

## Level blocks

### `environment`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `background` | a colour written "#rrggbb" or #null | #null | config | property |
| `fog` | a child node or #null | #null | config | child node |
| `ambient` | a child node or #null | #null | config | child node |
| `sky` | a child node or #null | #null | config | child node |
| `sun` | a child node or #null | #null | config | child node |
| `theme` | #true or #false | #true | config | property |

## Generators

Written `generate "<name>" …` in a level. Phase E7 runs them.

### `terrain`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seed` | a whole number or #null | #null | config | property |
| `size` | a number | 64 | config | property |
| `cells` | a whole number | 64 | config | property |
| `height` | a number | 6 | config | property |
| `feature` | a number | 24 | config | property |
| `octaves` | a whole number | 4 | config | property |
| `roughness` | a number | 0.5 | config | property |
| `flat` | a number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |
| `colors` | a child node | (see fields) | config | child node |
| `colors › low` | a colour written "#rrggbb" | "#4b6b3a" | config | property |
| `colors › high` | a colour written "#rrggbb" | "#9a8f6a" | config | property |

### `scatter`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seed` | a whole number or #null | #null | config | property |
| `prefab` | the id of a prefab | "" | config | property |
| `density` | a number | 1 | config | property |
| `spacing` | a number | 2 | config | property |
| `radius` | a number | 20 | config | property |
| `clear` | a number | 0 | config | property |
| `max-slope` | an angle in degrees | 90 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |
| `turn` | #true or #false | #true | config | property |

### `dungeon`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seed` | a whole number or #null | #null | config | property |
| `cols` | a whole number | 40 | config | property |
| `rows` | a whole number | 30 | config | property |
| `rooms` | a whole number | 8 | config | property |
| `min-size` | a whole number | 3 | config | property |
| `max-size` | a whole number | 8 | config | property |
| `caves` | a number | 0.15 | config | property |
| `round` | a number | 0.1 | config | property |
| `loops` | a number | 0.25 | config | property |
| `doors` | a number | 0.6 | config | property |
| `corridor-width` | a whole number | 1 | config | property |
| `spacing` | a whole number | 2 | config | property |
| `cell` | a number | 2 | config | property |
| `wall-height` | a number | 3 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |
| `colors` | a child node | (see fields) | config | child node |
| `colors › floor` | a colour written "#rrggbb" | "#6d6a64" | config | property |
| `colors › wall` | a colour written "#rrggbb" | "#3b3936" | config | property |
| `map` | the path of a data file | (none) | config | property |
| `kit` | the id of a kit | "" | config | property |
| `door-prefab` | the id of a prefab | "kit-door" | config | property |
| `locked-prefab` | the id of a prefab | "kit-door-locked" | config | property |
| `ceiling` | #true or #false | #false | config | property |
| `nav-cell` | a number | 0.4 | config | property |
| `symbols` | a list of a child node | (empty) | config | one `symbol` child node per item |
| `symbol › kind` | text | "" | config | property, or argument 1 |
| `symbol › prefab` | the id of a prefab | "" | config | property |

### `terrain-map`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `map` | the path of a data file | (none) | config | property |
| `cell` | a number | 2 | config | property |
| `height` | a number | 10 | config | property |
| `detail` | a whole number | 1 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |
| `outside` | a colour written "#rrggbb" | "#3a5e7a" | config | property |
| `tiles` | a list of a child node | (empty) | config | one `tile` child node per item |
| `tile › class` | text | "" | config | property, or argument 1 |
| `tile › sprite` | text | "" | config | property |
| `tile › color` | a colour written "#rrggbb" or #null | #null | config | property |

### `island`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seed` | a whole number or #null | #null | config | property |
| `size` | a number | 1024 | config | property |
| `cells` | a whole number | 256 | config | property |
| `radius` | a number | 300 | config | property |
| `ragged` | a number | 0.4 | config | property |
| `height` | a number | 60 | config | property |
| `depth` | a number | 12 | config | property |
| `feature` | a number | 180 | config | property |
| `octaves` | a whole number | 5 | config | property |
| `roughness` | a number | 0.5 | config | property |
| `parts` | a whole number | 1 | config | property |

## Events

A rule `on "<event>"` may filter on any single-valued field. An entity field is compared with a level name.

### `level-loaded`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `level` | text | "" | config | property |
| `from` | text | "" | config | property |

### `effect-requested`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `effect` | text | "" | config | property |
| `entity` | an entity's name | (none) | state | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `sound-requested`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `cue` | the id of a cue | "" | config | property |
| `entity` | an entity's name | (none) | state | property |

### `music-requested`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `track` | text | "" | config | property |
| `fade` | a number | -1 | config | property |

### `intensity-requested`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `intensity` | the id of a intensity | "" | config | property |
| `fade` | a number | -1 | config | property |

### `land-shaped`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `tool` | text | "" | config | property |
| `by` | an entity's name | (none) | state | property |
| `at` | 3 numbers | 0 0 0 | config | child node |
| `posts` | a whole number | 0 | config | property |

### `castle-shaken`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `by` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `spell-cast`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `spell` | text | "" | config | property |

### `spell-refused`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `spell` | text | "" | config | property |
| `why` | text | "" | config | property |

### `bolt-hit`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `spell` | text | "" | config | property |
| `owner` | a whole number | 0 | config | property |
| `target` | an entity's name | (none) | state | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `mana-claimed`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `mana` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `creature-slain`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `mana` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `castle-raised`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `level` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `keepstone-lost`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `cost` | a number | 0 | config | property |
| `why` | text | "" | config | property |

### `mana-banked`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `mana` | a whole number | 0 | config | property |
| `by` | one of "balloon", "castle" | "balloon" | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `balance-restored`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `mana` | a whole number | 0 | config | property |

### `balance-near`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `mana` | a whole number | 0 | config | property |

### `hurt`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `target` | an entity's name | (none) | state | property |
| `by` | a whole number | 0 | config | property |
| `amount` | a number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `strikes`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `by` | an entity's name | (none) | state | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `shot-hit`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `shot` | text | "" | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `castle-hurt`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `by` | a whole number | 0 | config | property |
| `amount` | a number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `castle-broken`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `level` | a whole number | 0 | config | property |
| `spilled` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `creature-crushed`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `balloon-lost`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `mana` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `wizard-fell`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `wizard-back`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `rock-landed`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `spell` | text | "" | config | property |
| `owner` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `storm-struck`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `spell` | text | "" | config | property |
| `owner` | a whole number | 0 | config | property |
| `from` | 3 numbers | 0 0 0 | config | child node |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `burrower-surfaced`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `at` | 3 numbers | 0 0 0 | config | child node |

### `arc-struck`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `from` | 3 numbers | 0 0 0 | config | child node |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `wizard-grappled`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `by` | a whole number | 0 | config | property |

### `mana-siphoned`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `by` | a whole number | 0 | config | property |
| `mana` | a number | 0 | config | property |
| `from` | 3 numbers | 0 0 0 | config | child node |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `shot-mirrored`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `eruption-coming`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `castle` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `wizard-home`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `from` | 3 numbers | 0 0 0 | config | child node |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `stone-visited`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `gives` | text | "" | config | property |
| `spell` | text | "" | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `creature-shrugged`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `target` | an entity's name | (none) | state | property |
| `by` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `mana-eaten`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `mana` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `eggs-laid`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `count` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `egg-hatched`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `at` | 3 numbers | 0 0 0 | config | child node |

### `mirage-came`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `from` | 3 numbers | 0 0 0 | config | child node |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `house-claimed`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `from` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `house-wavers`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `owner` | a whole number | 0 | config | property |
| `left` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `house-lost`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `flooded` | #true or #false | #false | config | property |
| `mana` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `undead-rose`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `undead` | text | "" | config | property |
| `owner` | a whole number | 0 | config | property |
| `count` | a whole number | 0 | config | property |
| `house` | #true or #false | #false | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `undead-fell`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `owner` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `maw-gathers`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `from` | 3 numbers | 0 0 0 | config | child node |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `cinderwing-hunts`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `balloon` | #true or #false | #false | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `cinderwing-lost`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `player` | a whole number | 0 | config | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `sleeper-woke`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `at` | 3 numbers | 0 0 0 | config | child node |

### `sleeper-settled`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `at` | 3 numbers | 0 0 0 | config | child node |

### `tide-rises`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `to` | a number | 0 | config | property |
| `left` | a whole number | 0 | config | property |

### `tide-stands`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `to` | a number | 0 | config | property |
| `left` | a whole number | 0 | config | property |

## Actions

Actions go in the body of an `on` rule. An entity is a level name, or `@field` for an entity field of the event.

### `spawn`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `prefab` | the id of a prefab | "" | config | property, or argument 1 |
| `name` | text or #null | #null | config | property |
| `count` | a whole number | 1 | config | property |
| `anchor` | text or #null | #null | config | property |
| `columns` | a whole number | 0 | config | property |
| `spacing` | a number | 0 | config | property |

### `despawn`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `set`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `add`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `remove`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |
| `component` | text | "" | config | property, or argument 2 |

### `emit`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `event` | text | "" | config | property, or argument 1 |

### `after`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seconds` | a number | 0 | config | property, or argument 1 |

### `enable`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `rule` | text | "" | config | property, or argument 1 |

### `disable`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `rule` | text | "" | config | property, or argument 1 |

### `load-level`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `level` | the id of a level | "" | config | property, or argument 1 |
| `at` | text | "" | config | property |

### `spawn-effect`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `effect` | the id of a effect | "" | config | property, or argument 1 |
| `entity` | an entity's name | (none) | state | property |
| `at` | 3 numbers | 0 0 0 | config | child node |

### `play-sound`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `cue` | the id of a cue | "" | config | property, or argument 1 |
| `entity` | an entity's name | (none) | state | property |

### `play-music`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `track` | the id of a music | "" | config | property, or argument 1 |
| `fade` | a number | -1 | config | property |

### `stop-music`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fade` | a number | -1 | config | property |

### `music-intensity`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `intensity` | the id of a intensity | "" | config | property, or argument 1 |
| `fade` | a number | -1 | config | property |
