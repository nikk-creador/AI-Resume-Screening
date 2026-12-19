import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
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

const child = spawn(python, ['-m', 'pytest'], {
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  stdio: 'inherit',
});

child.once('error', (error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
child.once('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
