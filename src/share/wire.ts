// The line between two Waddles: TLS with a key that only the invite holds. No server of ours, no certificate, no account.
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import type { TLSSocket } from 'node:tls';

export const CIPHERS = { ciphers: 'ECDHE-PSK-CHACHA20-POLY1305', minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2' } as const;
export type Role = 'viewer' | 'editor';
export type Invite = { id: string; key: Buffer; port: number; hosts: string[] };

export const newKey = () => ({ id: randomBytes(9).toString('base64url'), key: randomBytes(32) });
export const encode = (i: Invite) => `waddle:${Buffer.from(JSON.stringify([1, i.id, i.key.toString('base64url'), i.port, i.hosts])).toString('base64url')}`;
export const goodPort = (p: unknown): p is number => Number.isInteger(p) && (p as number) > 0 && (p as number) < 65536;
export const goodHosts = (h: unknown): h is string[] => Array.isArray(h) && h.length > 0 && h.length <= 12 && h.every((x) => typeof x === 'string' && /^[\w.:-]{1,80}$/.test(x));
export function decode(code: string): Invite {
  try {
    const [v, id, key, port, hosts] = JSON.parse(Buffer.from(code.trim().replace(/^(?:waddle|penguin):/, ''), 'base64url').toString());
    const raw = Buffer.from(key, 'base64url');
    if (v !== 1 || typeof id !== 'string' || raw.length !== 32 || !goodPort(port) || !goodHosts(hosts)) throw 0;
    return { id, key: raw, port, hosts };
  } catch { throw new Error('That is not an invite'); }
}
/** Addresses a friend could reach: the local network, and a VPN such as Tailscale. */
export const addresses = () => Object.values(networkInterfaces()).flat().filter((a) => a && !a.internal && a.family === 'IPv4' && !a.address.startsWith('169.254.')).map((a) => a!.address).slice(0, 8);

const MAX = 24 << 20, FIRST = 1 << 16;
/** Nobody without the key gets further than the handshake, and not for long. */
export const DOOR = { ...CIPHERS, handshakeTimeout: 8000 } as const;
/** Sends and reads one JSON object per line. The first one, which says who it is, has to be short. A line that cannot be used ends the connection, never Waddle. */
export function line(socket: TLSSocket, on: (message: any) => void) {
  let most = FIRST;
  let parts: Buffer[] = [], size = 0;
  socket.setNoDelay(true); socket.setKeepAlive(true, 15_000);
  socket.on('data', (data: Buffer) => {
    let from = 0;
    for (let at = data.indexOf(10); at >= 0; at = data.indexOf(10, from)) {
      const text = Buffer.concat([...parts, data.subarray(from, at)]).toString('utf8');
      parts = []; size = 0; from = at + 1;
      let message: any;
      try { message = JSON.parse(text); } catch { return void socket.destroy(); }
      if (message && typeof message.t === 'string') try { on(message); } catch { return void socket.destroy(); }
      most = MAX;
      if (socket.destroyed) return;
    }
    if (from < data.length) { parts.push(data.subarray(from)); size += data.length - from; if (size > most) socket.destroy(); }
  });
  return (message: object) => { if (!socket.destroyed && socket.writable) socket.write(JSON.stringify(message) + '\n'); };
}
