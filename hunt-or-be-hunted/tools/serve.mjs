// Play it locally: node tools/serve.mjs [port], then open the printed address.
import { serve } from './lib.mjs';
const { port } = await serve(+process.argv[2] || 8080);
console.log(`Hunt or be Hunted is at http://127.0.0.1:${port}/  (Ctrl+C stops it)`);
