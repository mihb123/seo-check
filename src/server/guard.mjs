import { lookup } from "node:dns";
import { lookup as lookupAsync } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { Agent, buildConnector, setGlobalDispatcher } from "undici";

const blocked = new BlockList();
for (const [net, prefix] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4]]) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]]) blocked.addSubnet(net, prefix, "ipv6");

const bare = (host) => String(host).replace(/^\[|\]$/g, "");

export function isPrivate(address) {
  const ip = bare(address);
  const v = isIP(ip);
  return v ? blocked.check(ip, v === 6 ? "ipv6" : "ipv4") : false;
}

function denied(host) {
  return Object.assign(new Error(`Chặn kết nối tới địa chỉ nội bộ: ${host}`), { code: "PRIVATE_ADDRESS" });
}

function guardedLookup(hostname, options, cb) {
  lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => isPrivate(a.address))) return cb(denied(hostname));
    if (options.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
}

export function blockPrivateNetworks() {
  const base = buildConnector({ lookup: guardedLookup });
  setGlobalDispatcher(new Agent({ connect: (opts, cb) => (isPrivate(opts.hostname) ? cb(denied(opts.hostname), null) : base(opts, cb)) }));
}

export async function assertPublicUrl(url) {
  const host = bare(new URL(url).hostname);
  const addrs = isIP(host) ? [{ address: host }] : await lookupAsync(host, { all: true }).catch(() => []);
  if (addrs.some((a) => isPrivate(a.address))) throw new Error("Không kiểm địa chỉ nội bộ (localhost, mạng LAN).");
}
