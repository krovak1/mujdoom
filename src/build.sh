#!/bin/sh
# spojí zdrojové části do game/game.js
cd "$(dirname "$0")" && cat p1_core.js p1b_tex.js p2_world.js p2b_desert.js p2c_base.js p2d_detail.js p2e_extra.js p2g_mall.js p2h_zahrada_data.js p2h_zahrada.js p2f_landmarks.js p3_fx.js p4a_vm.js p4b_weapons.js p4c_skins.js p4d_models.js p4e_hands.js p5a_toon.js p5_enemies.js p6_game.js p7_touch.js p8_net.js p8b_web.js p9_bots.js > ../game/game.js && echo "game/game.js sestaven"
