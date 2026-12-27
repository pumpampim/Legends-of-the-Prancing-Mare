# Authored worn character art
The inventory icons are not meshes or wearable art. A fitted pose atlas is original
full-character art: two distinct bodies per race, each rendered in matching poses,
with glove, wrist, fingers and the held weapon physically painted together.

## Pipeline
- Keep the 4-column × 2-row atlas in `img/scenes/actors/worn/`: male/female,
  idle, ordinary iron sword + shield, ordinary iron greatsword, wooden bow.
- Create a matched cloth atlas with the same anatomy, perspective, grip, outline
  and position. Additional material atlases must retain that pose registration.
- Manually measure each frame and its head, forearm/hand, chest and footwear
  boundaries. Store per-body and per-pose masks, and per-atlas registration in
  `actor-worn-rig.js`. For beasts the tail stays part of the torso, not the boots.
- Select each worn slot only by exact item material and variant. Never silently
  replace a unique or bound weapon with the ordinary weapon it resembles.
- Whole-figure renders use the uncut original when all parts come from one
  atlas. Mixed equipment uses anatomically partitioned surfaces, not scaled
  inventory icons. Additional pose families require actual painted grips. All ten races support right-hand iron sword, dual iron swords, iron mace/shield and iron crystal staff in a second four-column atlas with cloth and their primary armor; Nord additionally supports leather in this family. Third atlas supports spear/shield, iron pike, steel warhammer and ordinary steel crossbow; a fourth close family adds iron axe/shield, single dagger, dual daggers and battleaxe. These families now cover the ten races in their primary armor and cloth; precise mixed seam exceptions are recorded in the source registration. Other materials and exact unique weapons remain on compatibility rendering.
- Verify at normal character-card scale and on the game screen, including both
  sexes, bare body, full set, mixed equipment, every slot omitted and every
  supported grip. Automated t422/t424 check state, coverage, assets and masks;
  inspect actual screenshots too. Preserve legacy assets for unsupported items.

## Current coverage (12.2 release)
| Race | Sexes | Authored primary armor | Authored poses |
|---|---|---|---|
| Nord | 2 | iron (16), leather (8), steel, dwarven, ebony, daedric (visual-only), Stalhrim heavy/light, Nordic carved (4 each) | 16 |
| Orc | 2 | orcish (16), steel, iron, leather | 16 |
| Argonian | 2 | light chitin (16), iron, leather, steel | 16 |
| Khajiit | 2 | fur (16), leather, iron, steel | 16 |
| Dunmer | 2 | bonemold (16), leather, iron, steel | 16 |
| Imperial | 2 | heavy legion (16), iron, leather, steel | 16 |
| Breton | 2 | steel (16), iron, leather, dwarven, ebony, elven, glass, daedric (visual-only) | 16 |
| Redguard | 2 | lamellar (16), steel, iron, leather, elven, dwarven | 16 |
| Bosmer | 2 | leather (16), iron, steel | 16 |
| Altmer | 2 | elven (16), glass, iron, leather, steel | 16 |

All 20 playable race/sex profiles have a fitted primary armor atlas and matching plain clothed atlas in four families of four poses: idle, sword/shield, greatsword, bow; sword, dual swords, mace/shield, staff; spear/shield, pike, warhammer, crossbow; axe/shield, single right-hand dagger, dual daggers, battleaxe. There are 51 primary-pose racial material/subtype packs (49 actual ordinary catalogue sets, two Daedric visual-only) and 122 original pose atlases. Matching primary armor/cloth frames are authored for all four families, plus extra Nord leather. The close-weapon family uses exact iron weapon identities; ordinary dagger/axe have new individual icons and the existing single-sided battleaxe icon is retained. The renderer refuses to silently substitute named or bound items or unsupported material/grip families. Five races (Altmer, Dunmer, Imperial, Khajiit, Argonian) deliberately fall back on battleaxe with mismatched chest and gauntlet materials to avoid broken seams. T453 verified 1,280 catalogue combinations, 1,200 authored and 80 explicitly safe fallbacks. Other exact unique/mixed combinations continue to use compatibility rendering; do not describe them as finished authored art.
All atlas artwork here is original generated fantasy art for this project, not extracted from Skyrim, Diablo or Warcraft.

Appearance presets: five distinct visual identities per race/sex (100 choices), using 80 original generated alternate heads with accessible thumbnail gallery. Preserve the selected cosmetic ID through sheet and actor projection; hide alternate face under helmets. The same full model appears in creator, character card and scene panel. Tiny tactical tokens keep corresponding racial silhouettes. Independent body sliders and full fur/tail recoloring are not implemented.

Alternate registration source files are indexed by `tools/art/worn-alternates-manifest.json`. Extra grip families are indexed by `tools/art/worn-extensions-manifest.json`, with separately authored four-frame cloth and armor atlases and a fixed pose-family order. Run `npm run build:worn-alternates` and `npm run versions` after adding them. The face registration and alpha-bound measurement helper reads images without repainting them; visually inspect every resulting material, especially hands, heads, boot and sword overlap. Explicit crop rectangles retain a single figure if a generated atlas weapon/tail crosses a nominal cell edge. This is a staged 2D system, not a fully general 3D garment rig.

Cold idle creator art is packaged losslessly per race/sex (20 tiles, 70% fewer encoded source bytes on first idle pose); all decoded visible RGBA pixels equal the existing atlas, all held poses retain the registered whole atlas. Tactical map art in scene-actors.js: 592 overhead 128px sprites: 160 base covering all ten races, both sexes, primary armor/cloth, four exact held poses; 320 custom-appearance cloth variations; 112 additional exact close-grip sprites for Nord, Breton, Redguard, Bosmer, Altmer, Dunmer and Imperial. The last three races retain the compatibility renderer for those new close grips until their tactical art is ready. T455 checked each of the 112 new sprite files and actual paired player/GM rendering. SVG player and GM canvas use the same path. Light chitin and heavy legion are distinguished from the other armor class. Exact complete sets with helmets select the same authored sprite for all valid cosmetic presets. Default cloth profiles select the matching unarmored pose; the original four cloth poses support all custom head presets. New close cloth poses are authored for the classic head only; custom unarmored close poses deliberately fall back rather than replacing the selected face. NPCs, mixed gear and unsupported weapons retain existing tactical compatibility rendering.
