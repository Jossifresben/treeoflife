// The hosted copies of the historical images (spec §11), written by the build from src/data/images/: production writes
// only the approved ones, so a draft image never ships, not even unlinked; preview writes every one (src/lib/images.ts).
import { readFileSync } from 'node:fs';
import type { APIRoute, GetStaticPaths } from 'astro';
import { imageFile, loadImages, type HistoricalImage } from '../../lib/images';

export const getStaticPaths: GetStaticPaths = () => loadImages().map((img) => ({ params: { file: img.file.name }, props: { img } }));

export const GET: APIRoute = ({ props }) => {
  const img = props.img as HistoricalImage;
  return new Response(readFileSync(imageFile(img)), { headers: { 'Content-Type': img.file.type } });
};
