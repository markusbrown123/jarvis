# Fixed-layout walkthrough prompt (template)

Origin: Markus pasted a walkthrough MP4 into ChatGPT, which audited it frame by
frame (spawning furniture, warped openings, changing layouts, whip pans, blur
wipes, zooms) and wrote this much stricter generation prompt. This file is that
prompt turned into a template; `audit_loop.py` fills the `{{placeholders}}` from
`listing.json` (rooms, links, `geo.sees`) so it works for any property.

The words in the "never" lists are written for people. The Kling model has no
negative-prompt field (`higgsfield model get kling_o3_flf`), and
`transitions.prompt_problems` rejects prompts that contain "zoom" or "push-in",
so the segment prompt states every rule positively and the loop checks the
result with `prompt_problems` before it accepts it.

## Placeholders

| Placeholder | Filled from |
|---|---|
| `{{property}}` | listing `address_line` (or `label`) |
| `{{route}}` | numbered list of the shots' `room`, in order, with each threshold |
| `{{fixed_elements}}` | union of every shot's `geo.sees` |
| `{{from_room}}`, `{{to_room}}` | the pair's two shots |
| `{{threshold}}` | the link between the two `geo.space` values, or "none: same room" |
| `{{keep_visible}}` | `geo.sees` the two stills share (end still's list if none) |
| `{{move_hint}}` | the end shot's `move` (forward, through, turn, up) |
| `{{fixes}}` | one rule per confirmed issue from the last audit (empty on the first pass) |

## full-route

One continuous generation along the whole route (use it when the model takes a
long single clip or a multi-shot call; the per-pair route below is what the
start/end-frame pipeline uses).

```
Eye-level gimbal walk through ONE fixed floor plan: {{property}}. The camera is
held at standing eye height, level horizon, one consistent wide-angle lens for
the whole shot, moving at a steady walking pace. Only cross openings that
already exist in the plan.

Route, in this order, every turn and threshold visible at walking speed:
{{route}}

The floor plan never changes. Keep every wall, opening, mullion, rail, cabinet,
pendant, stool and piece of furniture fixed in count, size, position and
appearance: {{fixed_elements}}. Door panels stay as they are. An object that
leaves the frame is in exactly the same place when it comes back. New objects
are revealed naturally as the camera rounds a corner or clears an edge, never
created in view.

Exclude: invented props, duplicated furniture, moving fixtures, reshaped
openings, warped walls, changing layouts, whip pans, blur wipes, zooms, speed
ramps, camera jumps, aerial lifts, cuts, dissolves, people, text.
```

## segment

One start/end-frame transition (still N to still N+1). This is the text that
goes to `transitions.py` as the shot's `prompt`. Keep it positive, no word from
the "zoom" family, and under about 1,500 characters.

```
Eye-level gimbal walk at a steady walking pace, one continuous move, level horizon, one fixed wide-angle focal length throughout. The camera travels from the {{from_room}} to the {{to_room}}, {{move_hint}}, {{threshold}}. The floor plan is fixed: every wall, opening, window frame, rail, cabinet, pendant, stool and piece of furniture keeps the same count, size, position and look in every frame. Objects that leave the frame come back in the same place. New parts of the room appear only by being revealed around a corner or past an edge. Keep in view and unchanged: {{keep_visible}}. Door panels stay as they are. Parallax between near and far objects stays natural, walls stay straight and rigid, and the whole move stays at walking speed on the ground.{{fixes}}
```

## fix-rules

How a confirmed issue type becomes one positive sentence appended to
`{{fixes}}`. The loop reads this table; edit the sentences here and the next run
uses them.

| Issue type | Rule |
|---|---|
| `spawn` | Add nothing to the room: the {{what}} is not in the two frames, so it does not exist. |
| `vanish` | Keep the {{what}} in place and visible until the camera has passed it. |
| `count_change` | Keep the {{what}} at exactly the same count throughout, as in the two frames. |
| `morph` | Keep the {{what}} at one fixed shape and size, with its frame, panes and edges straight. |
| `layout_change` | Keep the room layout, furniture positions and walls exactly as in the start frame until the camera has moved on. |
| `smear` | Keep every object sharp and solid in every frame, with a steady lens and no ghosting. |
| `whip_pan` | Turn the camera slowly and evenly at walking pace; each turn takes its full time. |
| `blur_wipe` | Keep the picture sharp from the first frame to the last, with no wipe or blur between views. |
| `zoom` | Advance by walking with a constant focal length: near objects pass the lens edges faster than far ones. |
| `speed_ramp` | Hold one constant speed for the whole move. |
| `camera_jump` | Follow one unbroken camera path with no jump, cut or teleport. |
| `aerial_lift` | Stay at standing eye height on the ground for the whole move. |
| `lighting_shift` | Keep the light, time of day and colour of the room as in the start frame. |
| `seam_jump` | (free fix in the edit, never a regeneration) |
| `pair_mismatch` | (not fixable by prompt: the two stills disagree; make a new end still) |
