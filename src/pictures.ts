// The pictures that the game paints in code, for the review page (`npm run dev`, then /review/).

import { definePictures } from 'display-engine/content/node';
import { CarpetLook, SurfaceKind } from './sim/looks.ts';
import { paintRug, paintStar, paintSurface, type Painting } from './view/patterns.ts';

const SIDE = 256;
/** Surfaces keep their height in alpha, which a picture would show as see-through. */
const solid = (p: Painting): Painting => ({ ...p, data: p.data.map((v, i) => (i % 4 === 3 ? 255 : v)) });

export default definePictures((content) => [
  ...content.ids(SurfaceKind).map((id) => ({ id: `surfaces/${id}`, views: { default: solid(paintSurface(content.get(SurfaceKind, id), SIDE)) } })),
  { id: 'carpet/rug', views: { default: paintRug(CarpetLook.create()) } },
  { id: 'signs/star', views: { default: paintStar(SIDE) } },
]);
