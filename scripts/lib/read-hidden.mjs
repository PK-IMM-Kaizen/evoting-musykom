/** Membaca satu baris tanpa menampilkannya di terminal. */
export function readHidden(prompt) {
  process.stdout.write(prompt);
  const { stdin } = process;
  if (stdin.isTTY) stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  return new Promise((resolve) => {
    let value = '';
    const finish = () => {
      stdin.off('end', finish).off('data', onData);
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
      resolve(value);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') process.exit(130);
        if (ch === '\r' || ch === '\n') return finish();
        value = ch === '\b' || ch === '\u007f' ? value.slice(0, -1) : value + ch;
      }
    };
    stdin.on('end', finish).on('data', onData).resume();
  });
}
