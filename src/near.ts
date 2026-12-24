// Addresses that lead to this machine or its own network. A page on the internet must not send an agent there unasked.
import { lookup } from 'node:dns/promises';
import { BlockList, isIP, isIPv4 } from 'node:net';

const own = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]] as const) own.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 127], ['fc00::', 7], ['fe80::', 10]] as const) own.addSubnet(a, n, 'ipv6');

function nearAddress(ip: string): boolean {
  const v4 = /^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/i.exec(ip); // how a URL writes an old address inside a new one
  if (v4) { const [a, b] = [parseInt(v4[1]!, 16), parseInt(v4[2]!, 16)]; return nearAddress(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`); }
  return isIPv4(ip) ? own.check(ip, 'ipv4') : own.check(ip, 'ipv6');
}
/** By its name alone, as a `URL` gives it. */
export function near(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return isIP(h) ? nearAddress(h) : !h.includes('.') || /\.(?:localhost|local|lan|internal|home\.arpa)$/.test(h);
}
/** A public name can stand for an address in here. */
export async function leadsHome(host: string): Promise<boolean> {
  const h = host.replace(/^\[|\]$/g, ''); if (isIP(h)) return nearAddress(h);
  return (await lookup(h, { all: true })).some((a) => nearAddress(a.address));
}
