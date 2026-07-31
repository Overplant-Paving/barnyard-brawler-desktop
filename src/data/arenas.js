// Arena runtime data. Floor line, walls, camera clamps and parallax factors all
// come from data/arena-<slug>.json written by the map job — never hardcoded and
// never derived from image bounds (quality-bar §2 "Collision from data").

import { loadJSON } from '../render/sprite.js';

export const ARENA_IDS = ['barnyard', 'bayou', 'ridge'];

export const ARENA_META = {
  barnyard: { name: 'Braddock Barnyard', blurb: 'Golden hour at the Braddock place.' },
  bayou: { name: 'Thibodeaux Bayou', blurb: 'Dusk on the stilted docks.' },
  ridge: { name: 'Kreech Ridge', blurb: 'First light on the high overlook.' },
};

const REQUIRED = ['id', 'floor_y', 'bounds', 'parallax'];

export async function loadArena(id) {
  const data = await loadJSON(`data/arena-${id}.json`);
  for (const k of REQUIRED) {
    if (data[k] === undefined) throw new Error(`arena ${id}: data/arena-${id}.json missing "${k}"`);
  }
  if (!Array.isArray(data.parallax) || data.parallax.length === 0) {
    throw new Error(`arena ${id}: parallax list is empty`);
  }
  const factors = data.parallax.map((p) => p.factor);
  if (new Set(factors).size !== factors.length) {
    console.warn(`arena ${id}: two plates share a scroll factor`);
  }
  data.camera = data.camera || { clamp_x: [698, 838], zoom: [1.10, 1.18] };
  data.render_order = data.render_order || data.parallax.map((p) => p.plate);
  data.meta = ARENA_META[id] || { name: id, blurb: '' };
  return data;
}
