# Blender and modelling scripts

These scripts made the models and pictures in `game/mdl/` and the phone controls in `game/img/`. You don't need them to run the game: the finished files are already there.

They run with Blender's Python module (`pip install bpy pillow scikit-image`, tried with Blender 5.3). Run them from this folder, and create `out/` first.

| Script | Makes |
| --- | --- |
| `controls.py wheel\|brake\|gas out/x.png 720 64` | Steering wheel and pedals for phones |
| `leaves.py`, then `pack_leaves.py` | Tree leaves and palm fronds, in `game/mdl/` |
| `people.py`, `hand.py` | Track marshals and gloves, as raw data in `out/` |
| `podium.py` | People for the celebration, `game/mdl/team.json` |
| `pit_props.py ../game/mdl/pit.json` | Pit equipment |
| `pit_crew.py` | The pit crew, `game/mdl/crew.json` |
| `car_shading.py` | Contact shading of the car, `game/mdl/carao.json`. Needs `out/car.json`, the car's meshes exported from the running game. That export step isn't included. |
| `monuments/build.mjs` | Shapes of Charminar, the Secretariat and the Buddha's pedestal (needs three.js) |
| `monuments/buddha.py`, `bronze.py` | The two statues, sculpted as distance fields |
| `monuments/bake.py`, `buddha_bake.py`, `bronze_bake.py` | Shading for the monuments, packed into `game/mdl/` (run in the `monuments` folder) |

`podium.py`, `pit_props.py`, `pit_crew.py`, `pack_leaves.py`, `car_shading.py` and the bake scripts overwrite files the game uses, so commit your work first.
