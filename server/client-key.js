import net from "node:net";

// One key per client: an IPv4 address, or an IPv6 /64 (one home or phone network).
// IPv6 is expanded to all 8 groups first, so "2001:db8::1" and "2001:db8:0:0::2" share a key.
export function clientKey(addr = "") {
  const ip = String(addr).replace(/%.*$/, ""); // drop a zone id ("fe80::1%en0")
  const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4) return v4[1];
  if (!net.isIPv6(ip)) return ip || "?";
  let text = ip;
  const dotted = text.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/); // embedded IPv4 tail -> two hex groups
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number);
    text = text.slice(0, dotted.index) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined && tail ? tail.split(":") : [];
  const groups = tail === undefined ? h : [...h, ...Array(8 - h.length - t.length).fill("0"), ...t];
  return groups.slice(0, 4).map((g) => parseInt(g || "0", 16).toString(16)).join(":") + "::/64";
}
