# What each piece of furniture is made of. name: (triangles near, triangles far, picture tile, [(model, x, y, z, turn, scale or (sx, sy, sz), group along x)])
# metres; front is -z; Poly Haven models (CC0).
A = None
SPEC = dict(
  sofa=(1300, 260, 512, [('sofa_02', 0, 0, 0, 0, 1.22, A)]), sofa2=(2200, 300, 512, [('sofa_03', 0, 0, 0, 0, .92, A)]),
  armchair=(900, 180, 512, [('modern_arm_chair_01', 0, 0, 0, 0, 1.05, A)]), lounge=(900, 170, 256, [('mid_century_lounge_chair', 0, 0, 0, 0, .95, A)]),
  chair=(420, 90, 256, [('dining_chair_02', 0, 0, 0, 0, 1.0, A)]), table=(900, 120, 512, [('round_wooden_table_01', 0, 0, 0, 0, (1.05, .77, 1.05), A), ('tea_set_01', .1, .775, 0, 25, 1.25, A)]),
  desk=(1700, 160, 512, [('metal_office_desk', 0, 0, 0, 0, (.8, .98, .8), A), ('classic_laptop', .05, .77, 0, 0, .8, A), ('desk_lamp_arm_01', -.58, .77, .1, -40, .8, A)]),
  coffee=(500, 80, 256, [('modern_coffee_table_01', 0, 0, 0, 90, 1.05, A)]), bed=(2600, 340, 512, [('GothicBed_01', 0, 0, 0, 0, 1.12, A)]), daybed=(1000, 160, 256, [('vintage_day_bed', 0, 0, 0, 0, 1.0, A)]),
  tv=(1700, 160, 512, [('modern_wooden_cabinet', 0, 0, 0, 0, .82, A), ('Television_01', 0, .56, 0, 0, 1.25, A)]),
  bookshelf=(1100, 100, 256, [('wooden_bookshelf_worn', 0, 0, 0, 0, (.8, .98, .62), A)]), shelf=(700, 120, 256, [('steel_frame_shelves_01', 0, 0, 0, 0, (.155, .083, .125), A)]),
  stove=(1500, 140, 512, [('electric_stove', 0, 0, 0, 0, (1.05, 1.04, 1.05), A)]), counter=(700, 90, 512, [('painted_wooden_cabinet', 0, 0, 0, 0, (.88, .585, .96), A), ('vintage_microwave', .2, .912, 0, 0, .52, A)]),
  drawer=(1000, 140, 256, [('drawer_cabinet', 0, 0, 0, 0, .95, A)]), plant=(1500, 220, 256, [('potted_plant_04', 0, 0, 0, 0, 3.7, A)]),
  nightstand=(520, 80, 256, [('ClassicNightstand_01', 0, 0, 0, 0, .95, A)]), clock=(1200, 150, 256, [('vintage_grandfather_clock_01', 0, 0, 0, 0, .95, A)]), cabinet=(2300, 240, 512, [('vintage_cabinet_01', 0, 0, 0, 0, (.8, .84, .8), A)]),
  crate=(500, 60, 512, [('wooden_crate_02', 0, 0, 0, 90, (1.7, 1.95, .8), A)]), barrel=(520, 90, 256, [('Barrel_01', 0, 0, 0, 0, 1.03, A)]),
  boxes=(620, 90, 256, [('cardboard_box_01', -.1, 0, .02, 8, 1.35, A), ('cardboard_box_01', .48, 0, 0, 96, 1.05, A), ('cardboard_box_01', -.08, .45, 0, 60, 1.0, A)]),
  chest=(3400, 260, 512, [('treasure_chest', 0, 0, 0, 0, (1.28, .95, 1.0), A)]),
  jersey=(900, 120, 256, [('concrete_road_barrier', 0, 0, 0, 0, (1.5, 1.06, .95), A)]), hydrant=(1000, 140, 256, [('fire_hydrant', 0, 0, 0, 0, 1.05, 0)]), trash=(800, 120, 256, [('metal_trash_can', 0, 0, 0, 0, 1.0, 0)]),
  acunit=(700, 90, 256, [('exterior_aircon_unit', 0, -.38, 0, 0, 1.2, 0)]), bench=(500, 90, 256, [('painted_wooden_bench', 0, 0, 0, 0, (1.4, 1, 1), A)]), picnic=(600, 120, 256, [('wooden_picnic_table', 0, 0, 0, 0, (.82, 1.02, .6), A)]),
  generator=(1900, 180, 256, [('portable_generator', 0, 0, 0, 0, 1.65, A)]), tires=(900, 160, 256, [('old_tyre', 0, .0, 0, 'flat', 1.1, A), ('old_tyre', .05, .18, .02, 'flat', 1.1, A), ('old_tyre', -.03, .36, -.02, 'flat', 1.1, A)]),
  planter=(700, 90, 256, [('planter_box_01', 0, 0, 0, 0, 1.35, A)]), toolchest=(900, 100, 256, [('metal_tool_chest', 0, 0, 0, 0, 1.35, A)]), campfire=(900, 160, 256, [('stone_fire_pit', 0, 0, 0, 0, .8, A)]),
  picA=(120, 30, 256, [('hanging_picture_frame_02', 0, 0, 0, 0, 1.35, A)]), picB=(160, 30, 256, [('fancy_picture_frame_01', 0, 0, 0, 0, 1.5, A)]), mirror=(500, 40, 256, [('ornate_mirror_01', 0, 0, 0, 0, 1.5, A)]),
  trashbag=(500, 80, 256, [('trashbag', 0, 0, 0, 0, 1.15, A)]), covered=(1500, 240, 256, [('covered_car', 0, 0, 0, 0, 1.0, A)]),
  utilbox=(500, 60, 256, [('utility_box_01', 0, 0, 0, 0, 1.15, A)]), pendant=(600, 90, 256, [('modern_ceiling_lamp_01', 0, 0, 0, 0, 1.25, A)]), fan=(700, 100, 256, [('ceiling_fan', 0, 0, 0, 0, .95, A)]))
