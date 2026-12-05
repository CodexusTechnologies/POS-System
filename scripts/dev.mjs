// Starts the API server and the Vite dev server together: npm run dev
import { spawn } from 'node:child_process';

const run = (name, args, color) => {
  const p = spawn('npm', args, { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const tag = `\x1b[${color}m[${name}]\x1b[0m `;
  const out = (d) => process.stdout.write(d.toString().split('\n').filter(Boolean).map((l) => tag + l).join('\n') + '\n');
  p.stdout.on('data', out);
  p.stderr.on('data', out);
  return p;
};

const procs = [run('api', ['run', 'dev', '--workspace', 'server'], 36), run('web', ['run', 'dev', '--workspace', 'client'], 35)];
const stop = () => { procs.forEach((p) => p.kill()); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
