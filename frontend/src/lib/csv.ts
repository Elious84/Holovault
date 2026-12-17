type Cell = string | number | null | undefined;
export function csv(rows: Cell[][]) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const text = typeof cell === 'number' ? String(cell).replace('.', ',') : String(cell ?? '').replace(/^(?=\s*[=+@-])/, "'");
            return '"' + text.replaceAll('"', '""') + '"';
          })
          .join(';'),
      )
      .join('\r\n')
  );
}
export function download(name: string, rows: Cell[][]) {
  const blob = new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'holovault-' + name + '.csv' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
