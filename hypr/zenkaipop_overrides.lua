hl.layer_rule({ name = "zenkaipop-region-no-anim", match = { namespace = "^zenkaipop-region$" }, no_anim = true }) -- zenkaipop:region-no-anim
hl.layer_rule({ name = "zenkaipop-region-preview-no-anim", match = { namespace = "^zenkaipop-region-preview$" }, no_anim = true }) -- zenkaipop:region-preview-no-anim
hl.config({ ["general"] = { ["gaps_out"] = 14 } }) -- zenkaipop:hypr:general.gaps_out
hl.config({ ["general"] = { ["gaps_in"] = 6 } }) -- zenkaipop:hypr:general.gaps_in
hl.config({ ["decoration"] = { ["inactive_opacity"] = 1.00 } }) -- zenkaipop:hypr:decoration.inactive_opacity
hl.config({ ["general"] = { ["border_size"] = 2 } }) -- zenkaipop:hypr:general.border_size
hl.config({ ["misc"] = { ["animate_manual_resizes"] = true } }) -- zenkaipop:hypr:misc.animate_manual_resizes
hl.animation({ leaf = "workspaces", enabled = true, speed = 7.00, bezier = "menu_decel", style = "slidefadevert" }) -- zenkaipop:hypr:animation.workspaces
pcall(hl.config, { ["general"] = { ["col"] = { ["active_border"] = "rgba(00feeeee)", ["inactive_border"] = "rgba(00757bcc)" } } }) -- zenkaipop:apptheme:hyprland
