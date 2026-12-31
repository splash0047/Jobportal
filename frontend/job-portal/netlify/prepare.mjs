// Only Netlify's disposable build checkout is populated. Never commit a feed.
import { writeFile } from 'node:fs/promises';
import { publicSnapshot } from './functions/careers.mjs';
if (process.env.VITE_PUBLIC_BOARD === 'true') {
  const data = await publicSnapshot(true);
  console.log('Fetched', data.jobs.length, 'openings for the public preview.', data.unavailable);
  await writeFile(new URL('./preload.json', import.meta.url), JSON.stringify(data));
}
