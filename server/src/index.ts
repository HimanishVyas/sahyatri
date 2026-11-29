import { createApp } from './app.js';
import { osrmRouter } from './routing.js';

const port = Number(process.env.PORT ?? 3000);
const osrmUrl = process.env.OSRM_URL ?? 'http://localhost:5000';
const devAuth = process.env.NODE_ENV !== 'production' && process.env.DEV_AUTH !== 'false';

const app = createApp({ route: osrmRouter(osrmUrl), devAuth });
app.listen(port, () => {
  console.log(`sahyatri API on http://localhost:${port} (OSRM: ${osrmUrl}${devAuth ? ', DEV AUTH ON' : ''})`);
});
