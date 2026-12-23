/** Pictures travel between players as data URLs and are kept on disk as binary files. */
export function toBlob(data: string): Blob {
  const [head, body] = data.split(',') as [string, string];
  return new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type: head.slice(5, head.indexOf(';')) });
}

export async function toData(blob: unknown): Promise<string | null> {
  if (!(blob instanceof Blob)) return null;
  let text = '';
  for (const b of new Uint8Array(await blob.arrayBuffer())) text += String.fromCharCode(b);
  return `data:${blob.type};base64,${btoa(text)}`;
}
