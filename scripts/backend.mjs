import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const worker = process.argv[2] === 'worker';
const python = fileURLToPath(
  new URL(
    windows ? '../backend/.venv/Scripts/python.exe' : '../backend/.venv/bin/python',
    import.meta.url,
  ),
);

if (!existsSync(python)) {
  process.stderr.write(
    'Backend Python environment is missing. Follow the backend setup in README.md.\n',
  );
  process.exit(1);
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options });
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGINT' ? 130 : 1)));
  });
}

if (windows && !worker) {
  const status = await run('npm run db:start', [], { shell: true });
  if (status !== 0) process.exit(status);
}

const args = worker
  ? ['-m', 'backend.app.worker']
  : [
      '-m',
      'uvicorn',
      'app.main:app',
      '--reload',
      '--reload-dir',
      'backend/app',
      '--host',
      '127.0.0.1',
      '--port',
      '8000',
      '--app-dir',
      'backend',
      '--env-file',
      '.env',
    ];

process.exitCode = await run(python, args);
